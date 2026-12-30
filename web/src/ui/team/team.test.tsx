import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { fireEvent, screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { fingerprint, ofTeam, takeKey, userFingerprint } from "../../crypto/envelope.ts";
import { newKeyPair } from "../../crypto/primitives.ts";
import {
  control,
  fill,
  open,
  press,
  Reply,
  section,
  see,
  settle,
  until,
  type Routes,
} from "../../test/app.tsx";
import { card, enrollment, ids, inDays, me, team, teamPath, terms } from "../../test/data.ts";
import {
  adminKey,
  oldPair,
  person,
  PHRASE,
  serverVault,
  teamKeyFor,
  vaultOf,
  vaultRoutes,
} from "../../test/people.ts";
import { openWithPassphrase, ownKeys, withContent } from "../../vault/content.ts";
import { forgetVault } from "../../vault/store.ts";

afterEach(() => forgetVault(ids.ana));

const T = `/teams/${ids.team}`;
const people = [
  {
    user_id: ids.ana,
    alias: "Ana",
    role: "admin",
    joined_at: inDays(-9),
    email: "ana@example.org",
    owner: true,
  },
  {
    user_id: ids.rui,
    alias: "Rui",
    role: "athlete",
    joined_at: inDays(-3),
    email: "rui@example.org",
    owner: false,
  },
];
const invited = {
  id: ids.other,
  email: "eva@example.org",
  role: "admin",
  expires_at: inDays(5),
};
const none: Schemas["KeyView"] = {
  version: 0,
  public_key: null,
  kem_public_key: null,
  usable: false,
  own_wrap: null,
  holders: [],
  admins: [],
};

const routes = (change: Routes = {}): Routes => ({
  "GET /auth/me": me("admin"),
  [`GET ${T}/members`]: people,
  [`GET ${T}/invitations`]: [{ ...invited, state: "sent" }],
  [`GET ${T}/key`]: none,
  [`GET ${T}`]: team,
  ...change,
});

const mailed = (state: string) => routes({ [`GET ${T}/invitations`]: [{ ...invited, state }] });

test("an admin sees what happened to an invitation, and sends it again", async () => {
  for (const [state, text] of [
    ["sending", /O e-mail ainda não saiu/],
    ["sent", /E-mail enviado, válido até/],
    ["expired", /Expirou a/],
    ["something new", /Válido até/],
  ] as const) {
    await open(`${teamPath}/gerir/convites`, mailed(state));
    await see(text);
    const again = screen.queryByLabelText("Enviar de novo o convite de eva@example.org");
    assert.equal(again === null, state === "sending");
  }
  const app = await open(`${teamPath}/gerir/convites`, {
    ...mailed("failed"),
    [`POST ${T}/invitations`]: {},
  });
  await see(/O e-mail falhou/);
  await press("Enviar de novo o convite de eva@example.org");
  assert.deepEqual(app.sent(`POST ${T}/invitations`), [
    { email: "eva@example.org", role: "admin" },
  ]);
});

test("an admin manages people, invitations, and the settings", async () => {
  const app = await open(
    `${teamPath}/gerir/pessoas`,
    routes({
      [`PUT ${T}/members/${ids.rui}`]: undefined,
      [`DELETE ${T}/members/${ids.rui}`]: new Reply(409, "last_admin", "Não pode ser."),
      [`POST ${T}/invitations`]: {},
      [`DELETE ${T}/invitations/${ids.other}`]: undefined,
      [`PUT ${T}`]: {},
    }),
  );
  await press("Dar administração: Rui");
  assert.deepEqual(app.sent(`PUT ${T}/members/${ids.rui}`), [{ role: "admin" }]);
  await press("Remover Rui");
  await see("Não pode ser.");
  await press("Convites");
  const invitations = section("Convidar para a equipa");
  fill({ "E-mail": "novo@example.org", Papel: "admin" }, invitations);
  await press("Convidar", invitations);
  await see("O convite já vai a caminho.");
  assert.deepEqual(app.sent(`POST ${T}/invitations`), [
    { email: "novo@example.org", role: "admin" },
  ]);
  await press("Cancelar convite de eva@example.org");
  assert.equal(app.sent(`DELETE ${T}/invitations/${ids.other}`).length, 1);
  await press("Definições");
  fill(
    { Nome: "Lebres Novas", "Local da base": "Porto", Latitude: "41,15", Longitude: "-8.6" },
    section("Nome e base"),
  );
  await press("Guardar", section("Nome e base"));
  await see("Definições guardadas.");
  assert.deepEqual(app.sent(`PUT ${T}`), [
    { name: "Lebres Novas", home_label: "Porto", home_lat: 41.15, home_lon: -8.6 },
  ]);
});

test("an athlete sees the team and can leave, but reaches no admin page", async () => {
  const app = await open(
    `${teamPath}/membros`,
    routes({
      "GET /auth/me": me(),
      [`DELETE ${T}/members/${ids.ana}`]: undefined,
      [`GET ${T}/season`]: [],
    }),
  );
  assert.equal(screen.queryByText("Gerir"), null);
  await press("Sair da equipa");
  assert.equal(app.sent(`DELETE ${T}/members/${ids.ana}`).length, 1);
  const pages = [
    "provas",
    "criterios",
    "seccoes",
    "pessoas",
    "convites",
    "orcamento",
    "definicoes",
  ];
  for (const path of ["provas/nova", ...pages.map((page) => `gerir/${page}`)]) {
    await open(`${teamPath}/${path}`, routes({ "GET /auth/me": me() }));
    await see("Página não encontrada");
  }
  await open(`/equipas/${ids.other}`, routes());
  await see("Página não encontrada");
});

test("the team key is created on the device, with a copy for the own key and the compared admins", async () => {
  const rui = await newKeyPair();
  const eva = await newKeyPair();
  const { open: vault } = await vaultOf();
  const known = {
    ...vault,
    content: {
      ...vault.content,
      people: {
        ...vault.content.people,
        [ids.rui]: person(rui, true),
        [ids.third]: person(eva, false),
      },
    },
  };
  const admins = [
    adminKey(ids.ana, "Ana", ownKeys(vault)),
    adminKey(ids.rui, "Rui", rui),
    adminKey(ids.third, "Eva", eva),
    adminKey(ids.other, "Rita", null),
  ];
  const app = await open(
    `${teamPath}/gerir/definicoes`,
    routes({
      ...vaultRoutes(serverVault(await withContent(known, {}))),
      [`GET ${T}/key`]: { ...none, admins },
      [`POST ${T}/key`]: undefined,
    }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see(/A equipa ainda não tem chave/);
  await press("Criar chave da equipa");
  await until(() => assert.equal(app.sent(`POST ${T}/key`).length, 1));
  const [body] = app.sent(`POST ${T}/key`) as [Schemas["KeyBody"]];
  assert.deepEqual(
    body.wraps.map((wrap) => wrap.user_id),
    [ids.ana, ids.rui],
  );
  const taken = await takeKey(
    rui,
    body.wraps[1]!.sealed,
    {
      ...ofTeam(ids.team),
      version: 1,
      publicKey: body.public_key,
      kemPublicKey: body.kem_public_key ?? null,
    },
    ids.rui,
  );
  assert.equal(taken.publicKey, body.public_key);
  assert.equal(JSON.stringify(body).includes(taken.privateKey), false);
  // Eva was not compared, so she gets no copy, and the page says so.
  await see(/Sem cópia da chave nova:/);
});

test("an admin compares the key of another admin, then gives access, and can change the key", async () => {
  const { open: vault, server } = await vaultOf();
  const rui = await newKeyPair();
  const { pair, view } = await teamKeyFor({ id: ids.ana, ...ownKeys(vault) });
  const admins = [...view.admins, adminKey(ids.rui, "Rui", rui), adminKey(ids.other, "Eva", null)];
  const app = await open(
    `${teamPath}/gerir/definicoes`,
    routes({
      ...vaultRoutes(server),
      [`GET ${T}/key`]: { ...view, admins },
      [`POST ${T}/key/1/wraps`]: undefined,
      [`POST ${T}/key`]: new Reply(409, "key_changed", "A chave já mudou."),
    }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Ainda não tem cofre");
  // The key of Rui was never compared: there is no plain "Dar acesso".
  await see("Não confirmado");
  assert.equal(screen.queryByRole("button", { name: "Dar acesso a Rui" }), null);
  await press("Comparar a impressão de Rui");
  await see(await userFingerprint(ids.rui, rui));
  await press("Confirmar e dar acesso a Rui");
  await until(() => assert.equal(app.sent(`POST ${T}/key/1/wraps`).length, 1));
  const [wrap] = app.sent(`POST ${T}/key/1/wraps`) as [Schemas["WrapBody"]];
  assert.equal(
    (await takeKey(rui, wrap.sealed, { ...ofTeam(ids.team), version: 1, ...pair }, ids.rui))
      .privateKey,
    pair.privateKey,
  );
  // The comparison is in the vault now.
  const puts = app.sent("PUT /me/vault") as Schemas["VaultBody"][];
  const saved = await openWithPassphrase(puts.at(-1)!.backup!, PHRASE);
  assert.deepEqual(saved.content.people?.[ids.rui], person(rui, true));
  await press("Trocar a chave");
  await see("A chave já mudou.");
  const stranger = await teamKeyFor({ id: ids.ana, ...rui });
  app.server.table[`GET ${T}/key`] = { ...stranger.view, admins };
  app.server.table[`POST ${T}/key`] = undefined;
  await press("Trocar a chave");
  await until(() => assert.equal(app.sent(`POST ${T}/key`).length, 2));
  await settle();
  await see(/não abre com este cofre/);
});

test("the fingerprint comes from the opened key, and a key that changed blocks every grant", async () => {
  const { open: vault } = await vaultOf();
  const own = ownKeys(vault);
  const rui = await newKeyPair();
  const real = await teamKeyFor({ id: ids.ana, ...own });
  const forged = await teamKeyFor({ id: ids.ana, ...own });
  const known = await withContent(vault, {
    trusted: { [ids.team]: await fingerprint(ofTeam(ids.team), real.pair) },
    people: {
      ...vault.content.people,
      [ids.rui]: person(rui, true),
    },
  });
  const admins = [...forged.view.admins, adminKey(ids.rui, "Rui", rui)];
  const app = await open(
    `${teamPath}/gerir/definicoes`,
    routes({
      ...vaultRoutes(serverVault(known)),
      [`GET ${T}/key`]: { ...forged.view, admins },
      [`POST ${T}/key/1/wraps`]: undefined,
    }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see("A chave da equipa não é a que aceitaste.");
  await see(await fingerprint(ofTeam(ids.team), forged.pair));
  await press("Dar acesso a Rui");
  await see(/não é a que aceitaste/);
  assert.deepEqual(app.sent(`POST ${T}/key/1/wraps`), []);
  // Another key listed than the one the copy holds: the page shows the error and no print of the server.
  const lie = { ...forged.view, admins, public_key: real.pair.publicKey };
  app.server.table[`GET ${T}/key`] = lie;
  await open(
    `${teamPath}/gerir/definicoes`,
    routes({ ...vaultRoutes(serverVault(known)), [`GET ${T}/key`]: lie }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see(/não é a da tua cópia/);
});

test("without a copy, an admin sees who can give one", async () => {
  const { open: vault, server } = await vaultOf();
  const { view } = await teamKeyFor({ id: ids.rui, ...ownKeys(vault) });
  await open(
    `${teamPath}/gerir/definicoes`,
    routes({
      "GET /me/vault": server,
      [`GET ${T}/key`]: {
        ...view,
        own_wrap: null,
        usable: true,
        admins: [adminKey(ids.ana, "Ana", ownKeys(vault))],
      },
    }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Sem cópia da chave");
  await open(
    `${teamPath}/gerir/definicoes`,
    routes({ "GET /me/vault": server, [`GET ${T}/key`]: { ...view, usable: false } }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see(/Saiu um administrador/);
});

test("the season lists races by month and by view", async () => {
  const season = [
    { race: card, terms, going: 3, mine: enrollment },
    {
      race: { ...card, id: ids.other, name: "Prova em Votação", status: "cancelled" },
      terms: { ...terms, stage: "candidate", deadline: null },
      going: 0,
      mine: { ...enrollment, status: "cancelled" },
    },
    {
      race: { ...card, id: ids.long, name: "Prova Passada", start_date: "2026-01-10" },
      terms,
      going: 1,
      mine: { ...enrollment, distance_name: "" },
    },
    {
      race: { ...card, id: ids.short, name: "Prova Esquecida" },
      terms: { ...terms, stage: "dropped" },
      going: 0,
      mine: null,
    },
  ];
  const year = Number(inDays(0).slice(0, 4));
  const asked: (string | null)[] = [];
  const seasonOf = (call: { query: URLSearchParams }) => {
    asked.push(call.query.get("year"));
    return call.query.get("year") === String(year) ? season : [];
  };
  const app = await open(
    teamPath,
    routes({
      [`GET ${T}/season`]: seasonOf,
      [`PUT ${T}/races/${ids.other}/vote`]: undefined,
      "GET /me/questions": [{}],
    }),
  );
  const titles = () => screen.getAllByRole("heading", { level: 3 }).map((item) => item.textContent);
  assert.deepEqual(titles(), ["Trail da Serra Fictícia"]);
  assert.ok(screen.getByText(/Uma equipa pediu/));
  await press("Em votação");
  assert.match(app.place(), /vista=votar/);
  assert.deepEqual(titles(), ["Prova em Votação"]);
  assert.ok(screen.getByText("Cancelada"));
  await press("Talvez");
  assert.deepEqual(app.sent(`PUT ${T}/races/${ids.other}/vote`), [{ value: 1 }]);
  await press("As minhas");
  assert.match(app.place(), /vista=mine/);
  assert.deepEqual(titles(), ["Trail da Serra Fictícia", "Prova Passada"]);
  // The coming races are those of this year and of the next. The last year may still wait for opinions.
  assert.deepEqual([...new Set(asked)].sort(), [year - 1, year, year + 1].map(String));
  await press("Passadas");
  assert.deepEqual(titles(), ["Prova Passada"]);
  await press("Ano anterior");
  await see("Sem provas nesta lista");
  assert.ok(app.place().endsWith(`ano=${year - 1}`));
  await press("Ano seguinte");
  await open(teamPath, routes({ [`GET ${T}/season`]: [] }));
  await see("Escolhe provas no calendário nacional, ou acrescenta uma que lá não esteja.");
  await open(teamPath, routes({ "GET /auth/me": me(), [`GET ${T}/season`]: [] }));
  await see("Quando a equipa escolher provas, aparecem aqui.");
});

test("a person in two teams can switch", async () => {
  const account = me();
  account.teams.push({ id: ids.other, name: "Raposas", role: "athlete" });
  const app = await open(
    `${teamPath}/membros`,
    routes({ "GET /auth/me": account, [`GET /teams/${ids.other}/season`]: [] }),
  );
  const choice = control("Equipa");
  fill({ Equipa: ids.other });
  await see("Sem provas nesta lista");
  assert.ok(choice);
  assert.equal(app.place(), `/equipas/${ids.other}`);
  assert.ok(within(screen.getByRole("navigation", { name: "Equipa" })).getByText("Época"));
});

test("a race that is over asks who took part, until there is an answer", async () => {
  const year = Number(inDays(0).slice(0, 4));
  const over = {
    race: { ...card, name: "Prova Passada", start_date: `${year - 1}-12-27` },
    terms,
    going: 1,
    mine: { ...enrollment, status: "confirmed" },
    review_due: true,
  };
  const save = `PUT ${T}/races/${ids.race}/ratings/me`;
  const known = {
    user_id: ids.ana,
    alias: "Ana",
    year: year - 1,
    overall: 4,
    again: null,
    tips: "",
  };
  let answered = false;
  const app = await open(
    teamPath,
    routes({
      "GET /auth/me": me(),
      [`GET ${T}/season`]: ({ query }: { query: URLSearchParams }) =>
        query.get("year") === String(year - 1) ? [{ ...over, review_due: !answered }] : [],
      [`GET ${T}/races/${ids.race}/ratings`]: { average: 4, items: [known] },
      [save]: () => {
        answered = true;
      },
    }),
  );
  const box = section("Como foi Prova Passada?");
  await press("Dizer se voltavas", box);
  // The mark from before stays, so only the vote is missing.
  assert.equal(screen.getByRole<HTMLInputElement>("radio", { name: /^4/ }).checked, true);
  fireEvent.click(screen.getByRole("radio", { name: "Sim" }));
  await press("Enviar opinião", box);
  const [sent] = app.sent(save) as [Schemas["RatingBody"]];
  assert.deepEqual([sent.overall, sent.again], [4, 2]);
  await until(() => assert.equal(screen.queryByText("Como foi Prova Passada?"), null));
});

/** A team and a vault from before protocol 2. */
async function before() {
  const { open: vault } = await vaultOf();
  const old = await withContent(vault, {
    kem_seed: undefined,
    kem_public_key: undefined,
    people: { [ids.ana]: person(oldPair(ownKeys(vault)), true) },
  });
  const pair = oldPair(await newKeyPair());
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(old) }, 1, pair);
  return { server: serverVault(old), view };
}

test("a vault and a team of before protocol 2 get it when an admin opens them and changes the key", async () => {
  window.confirm = () => true;
  const { server, view } = await before();
  const app = await open(
    `${teamPath}/gerir/definicoes`,
    routes({ ...vaultRoutes(server), [`GET ${T}/key`]: view, [`POST ${T}/key`]: undefined }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Há uma cifra mais forte para esta chave.");
  const puts = () => app.sent("PUT /me/vault") as Schemas["VaultBody"][];
  await until(() => assert.ok(puts().some((body) => body.kem_public_key)));
  await settle();
  await press("Trocar a chave");
  await until(() => assert.equal(app.sent(`POST ${T}/key`).length, 1));
  const [body] = app.sent(`POST ${T}/key`) as [Schemas["KeyBody"]];
  assert.ok(body.kem_public_key);
  await settle();
  const saved = await openWithPassphrase(puts().at(-1)!.backup!, PHRASE);
  assert.deepEqual(saved.content.kem_teams, [ids.team]);
});

test("an admin who did not open the vault since protocol 2 gets no copy yet", async () => {
  const { open: vault, server } = await vaultOf();
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(vault) });
  const rui = adminKey(ids.rui, "Rui", oldPair(await newKeyPair()));
  await open(
    `${teamPath}/gerir/definicoes`,
    routes({
      ...vaultRoutes(server),
      [`GET ${T}/key`]: { ...view, admins: [...view.admins, rui] },
    }),
  );
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Tem de abrir o cofre uma vez");
  assert.equal(screen.queryByText("Há uma cifra mais forte para esta chave."), null);
});
