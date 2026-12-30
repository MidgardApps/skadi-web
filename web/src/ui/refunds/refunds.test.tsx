import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { fromBase64, utf8 } from "../../crypto/bytes.ts";
import { openAccount, sealAccount, type Account } from "../../crypto/refund.ts";
import { fill, open, press, Reply, section, see, type Routes } from "../../test/app.tsx";
import { fakeCanvas, PICTURE } from "../../test/canvas.ts";
import { enrollment, ids, me, race, seasonRace, teamPath } from "../../test/data.ts";
import { ownKeys } from "../../vault/content.ts";
import type { PublicKeys } from "../../crypto/primitives.ts";
import { PHRASE, PROFILE, teamKeyFor, vaultOf, vaultRoutes } from "../../test/people.ts";
import { forgetVault } from "../../vault/store.ts";

let restore = () => undefined as void;
afterEach(async () => {
  restore();
  await forgetVault(ids.ana);
});

const RACE = `${teamPath}/provas/${ids.race}`;
const PAGE = `${teamPath}/gerir/reembolsos`;
const T = `/teams/${ids.team}`;
const REFUND = "00000000-0000-4000-8000-000000000bb1";
const ONE = `${T}/refunds/${REFUND}`;
const IBAN = "PT50000201231234567890154";
const LIMIT = "2027-06-01T10:00:00Z";

const refund: Schemas["RefundView"] = {
  id: REFUND,
  team_id: ids.team,
  race_id: ids.race,
  race_name: race.facts.name,
  user_id: ids.rui,
  alias: "Rui",
  amount_cents: 1850,
  state: "requested",
  reason: "",
  created_at: "2027-01-10T10:00:00Z",
  closed_at: null,
  fields: ["holder", "iban"],
  document_until: LIMIT,
};
const own = { ...refund, user_id: ids.ana, alias: "Ana" };
const refused = {
  ...own,
  state: "refused",
  reason: "Falta o recibo.",
  closed_at: LIMIT,
  fields: [],
  document_until: null,
};

const onRace = (change: Routes = {}, mine: Partial<Schemas["EnrollmentView"]> = {}): Routes => ({
  [`GET ${T}/races/${ids.race}`]: race,
  [`GET ${T}/season/${ids.race}`]: {
    ...seasonRace,
    mine: { ...enrollment, status: "enrolled", payment: "paid_by_athlete", ...mine },
  },
  "GET /me/refunds": [],
  ...change,
});

/** An account with a vault and the key of the team. */
async function keys() {
  const { open: vault, server } = await vaultOf();
  const { pair, view } = await teamKeyFor({ id: ids.ana, ...ownKeys(vault) });
  const routes: Routes = { ...vaultRoutes(server), [`GET ${T}/key`]: view };
  return { pair, view, routes };
}

const unlock = async (box: string) => {
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir", section("Abrir o cofre"));
  await see(box);
};

test("an athlete asks for a refund, and only the team can read the account", async () => {
  ({ restore } = fakeCanvas({ width: 3200, height: 1600 }));
  const { pair, routes } = await keys();
  const app = await open(RACE, onRace({ ...routes, "POST /me/refunds": own }));
  await press("Pedir reembolso");
  await unlock("Enviar pedido");
  const box = section("Reembolso");
  const receipt = new File(["photo with a place"], "recibo.heic");
  fill(
    { IBAN: "PT50 0002 0123 1234 5678 9015 5", "Valor em euros": "18,50", Recibo: receipt },
    box,
  );
  await press("Enviar pedido");
  await see(/Este IBAN não é válido/);
  fill({ IBAN: "pt50 0002 0123 1234 5678 9015 4" }, box);
  await press("Enviar pedido");
  await see("Pedir reembolso");
  const [sent] = app.sent("POST /me/refunds") as [Schemas["RefundBody"]];
  assert.equal(sent.amount_cents, 1850);
  assert.deepEqual(sent.document.fields, ["holder", "iban", "receipt"]);
  const said = JSON.stringify(sent);
  assert.ok(!said.includes(IBAN) && !said.includes("Exemplo"));
  const address = {
    teamId: ids.team,
    teamKeyVersion: 1,
    athleteId: ids.ana,
    id: sent.id,
    amountCents: 1850,
  };
  assert.deepEqual(await openAccount(pair, address, sent.document), {
    holder: PROFILE.full_name,
    iban: IBAN,
    receipt: { type: "image/webp", file: PICTURE },
  });
  // The vault remembers the key of the team that got the account.
  assert.equal(app.sent("PUT /me/vault").length, 1);
});

test("an amount and a small file are needed", async () => {
  const { routes } = await keys();
  const app = await open(RACE, onRace(routes, { team_share_cents: 0 }));
  await press("Pedir reembolso");
  await unlock("Enviar pedido");
  const box = section("Reembolso");
  fill({ IBAN, "Valor em euros": "nada" }, box);
  await press("Enviar pedido");
  await see(/Escreve o valor/);
  const large = new File([utf8("%PDF-"), new Uint8Array(1_400_000)], "recibo.pdf");
  fill({ "Valor em euros": "5", Recibo: large }, box);
  await press("Enviar pedido");
  await see(/Este PDF é demasiado grande/);
  assert.deepEqual(app.sent("POST /me/refunds"), []);
});

test("a JPEG of a browser that writes no WebP and a PDF are sealed with their type", async () => {
  ({ restore } = fakeCanvas({ jpeg: fromBase64("_9j_2gACCQn_2Q") }));
  const { pair, routes } = await keys();
  const app = await open(RACE, onRace({ ...routes, "POST /me/refunds": own }));
  const types = [];
  for (const file of [new File(["x"], "a.jpg"), new File(["%PDF-1.4"], "a.pdf")]) {
    await press("Pedir reembolso");
    if (types.length === 0) {
      await unlock("Enviar pedido");
    }
    fill({ IBAN, Recibo: file }, section("Reembolso"));
    await press("Enviar pedido");
    await see("Pedir reembolso");
    const sent = app.sent("POST /me/refunds").at(-1) as Schemas["RefundBody"];
    const address = {
      teamId: ids.team,
      teamKeyVersion: 1,
      athleteId: ids.ana,
      id: sent.id,
      amountCents: sent.amount_cents,
    };
    types.push((await openAccount(pair, address, sent.document)).receipt?.type);
  }
  assert.deepEqual(types, ["image/jpeg", "application/pdf"]);
});

test("nobody asks for what the team paid, or asks twice", async () => {
  await open(RACE, onRace({}, { payment: "paid_by_team" }));
  assert.equal(screen.queryByRole("region", { name: "Reembolso" }), null);
  await open(RACE, onRace({}, { status: "interested" }));
  assert.equal(screen.queryByRole("region", { name: "Reembolso" }), null);
  await open(RACE, onRace({ "GET /me/refunds": [own] }));
  const box = section("Reembolso");
  assert.ok(within(box).getByText("Pedido"));
  assert.ok(within(box).getByText(/são apagados até 01\/06\/2027/));
  assert.equal(within(box).queryByRole("button", { name: "Pedir reembolso" }), null);
  await open(RACE, onRace({ "GET /me/refunds": [refused] }));
  await see("Motivo: Falta o recibo.");
  assert.ok(within(section("Reembolso")).getByRole("button", { name: "Pedir reembolso" }));
});

test("an athlete takes a request back", async () => {
  window.confirm = () => true;
  const app = await open(
    RACE,
    onRace({ "GET /me/refunds": [own], [`DELETE /me/refunds/${REFUND}`]: undefined }),
  );
  await press("Retirar pedido");
  assert.equal(app.sent(`DELETE /me/refunds/${REFUND}`).length, 1);
});

test("an athlete sends the account again after the key of the team changed", async () => {
  const { pair, routes } = await keys();
  const lost = { ...own, fields: [], document_until: null };
  const name = `PUT /me/refunds/${REFUND}/document`;
  const app = await open(RACE, onRace({ ...routes, "GET /me/refunds": [lost], [name]: own }));
  await press("Voltar a enviar");
  await unlock("Enviar dados");
  fill({ IBAN }, section("Reembolso"));
  await press("Enviar dados");
  await see("Voltar a enviar");
  const [sent] = app.sent(name) as [Schemas["DocumentBody"]];
  const address = {
    teamId: ids.team,
    teamKeyVersion: 1,
    athleteId: ids.ana,
    id: REFUND,
    amountCents: 1850,
  };
  assert.equal((await openAccount(pair, address, sent)).iban, IBAN);
});

const LIST = `GET ${T}/refunds`;

/** What the server hands out for a request. */
async function handed(team: PublicKeys, account: Account, amountCents = 1850) {
  const address = {
    teamId: ids.team,
    teamKeyVersion: 1,
    athleteId: ids.rui,
    id: REFUND,
    amountCents,
  };
  const { fields, sealed } = await sealAccount(team, address, account);
  return {
    id: REFUND,
    team_id: ids.team,
    team_key_version: 1,
    athlete_id: ids.rui,
    amount_cents: amountCents,
    fields,
    sealed,
  };
}

test("an admin opens the account, approves, and marks as paid", async () => {
  window.confirm = () => true;
  const { pair, routes } = await keys();
  const account: Account = {
    holder: "Rui Exemplo",
    iban: IBAN,
    receipt: { type: "image/webp", file: PICTURE },
  };
  const box = { state: "requested" };
  const app = await open(PAGE, {
    "GET /auth/me": me("admin"),
    ...routes,
    [LIST]: () => [{ ...refund, state: box.state }],
    [`POST ${ONE}/open`]: await handed(pair, account),
    [`PUT ${ONE}/state`]: ({ body }: { body: unknown }) => {
      box.state = (body as Schemas["Decision"]).state;
      return refund;
    },
  });
  await press("Ver dados da conta de Rui");
  await unlock("Ver dados da conta de Rui").catch(() => undefined);
  await press("Abrir");
  await see("PT50 0002 0123 1234 5678 9015 4");
  await see("Rui Exemplo");
  const picture = screen.getByRole("img", { name: "Recibo" });
  assert.match(picture.getAttribute("src") ?? "", /^data:image\/webp;base64,[A-Za-z0-9+/]+$/);
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
  await press("Guardar recibo");
  await press("Fechar dados");
  assert.equal(screen.queryByText("Rui Exemplo"), null);
  await press("Aprovar");
  await press("Marcar como pago");
  assert.deepEqual(app.sent(`PUT ${ONE}/state`), [{ state: "approved" }, { state: "paid" }]);
});

test("a document for another amount, or that was changed, shows no account", async () => {
  const { pair, routes } = await keys();
  const account: Account = { holder: "Rui Exemplo", iban: IBAN };
  const other = await handed(pair, account, 9900);
  for (const answer of [other, { ...other, amount_cents: 1850 }]) {
    await open(PAGE, {
      "GET /auth/me": me("admin"),
      ...routes,
      [LIST]: [refund],
      [`POST ${ONE}/open`]: answer,
    });
    await press("Ver dados da conta de Rui");
    fill({ "Palavra-passe do cofre": PHRASE });
    await press("Abrir", section("Abrir o cofre"));
    await press("Abrir");
    await see(/Não pagues, e pede ao atleta/);
    assert.equal(screen.queryByText("Rui Exemplo"), null);
  }
});

test("an admin refuses with a reason, and reads why something failed", async () => {
  const app = await open(PAGE, {
    "GET /auth/me": me("admin"),
    [LIST]: [{ ...refund, fields: [] }],
    [`PUT ${ONE}/state`]: new Reply(409, "wrong_order", "Este pedido já mudou."),
  });
  await see(/tem de voltar a enviar/);
  await press("Recusar");
  await press("Cancelar");
  await press("Recusar");
  fill({ Motivo: "Falta o recibo." });
  await press("Recusar pedido");
  await see("Este pedido já mudou.");
  assert.deepEqual(app.sent(`PUT ${ONE}/state`), [{ state: "refused", reason: "Falta o recibo." }]);
});

test("closed requests show how they ended, and athletes have no such page", async () => {
  await open(PAGE, {
    "GET /auth/me": me("admin"),
    [LIST]: [{ ...refused, alias: "Rui" }],
  });
  await see("Motivo: Falta o recibo.");
  assert.equal(screen.queryByRole("button", { name: "Aprovar" }), null);
  await open(PAGE, { "GET /auth/me": me("admin"), [LIST]: [] });
  await see("Sem pedidos de reembolso");
  await open(PAGE);
  await see("Página não encontrada");
});

test("the notice about a request leads an admin to the list", async () => {
  const notice = {
    id: ids.other,
    team_id: ids.team,
    race_id: ids.race,
    text: "Há um pedido.",
    created_at: LIMIT,
    read: true,
  };
  await open("/avisos", {
    "GET /me/notices": {
      unread: 0,
      items: [
        { ...notice, kind: "refund_requested" },
        { ...notice, id: ids.third, kind: "refund_paid", text: "A equipa pagou." },
      ],
    },
  });
  const links = ["Há um pedido.", "A equipa pagou."].map((text) =>
    screen.getByText(text).closest("a")?.getAttribute("href"),
  );
  assert.deepEqual(links, [PAGE, RACE]);
});
