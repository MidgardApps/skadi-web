import assert from "node:assert/strict";
import test from "node:test";
import { screen } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { control, fill, open, press, Reply, section, see, type Routes } from "../../test/app.tsx";
import {
  card,
  ids,
  inDays,
  me,
  race,
  ranking,
  scoring,
  seasonRace,
  sections,
  team,
  teamPath,
  terms,
} from "../../test/data.ts";
import { PHRASE, teamKeyFor, vaultOf, vaultRoutes } from "../../test/people.ts";
import { ownKeys, type OpenVault } from "../../vault/content.ts";
import { openContent, type VaultDocument } from "../../crypto/vault.ts";
import { forgetVault } from "../../vault/store.ts";

const T = `/teams/${ids.team}`;
const ROWS = `${T}/sections/${ids.long}/members`;
const member = (user_id: string, alias: string, role = "athlete") => ({
  user_id,
  alias,
  role,
  joined_at: inDays(-3),
  email: null,
  owner: false,
});
const people = [member(ids.ana, "Ana"), member(ids.rui, "Rui"), member(ids.third, "Eva")];
const inside = [
  { user_id: ids.ana, alias: "Ana", role: "admin" },
  { user_id: ids.rui, alias: "Rui", role: "athlete" },
];

const KEY = `${T}/sections/${ids.long}/key`;
const noKey: Schemas["KeyView"] = {
  version: 0,
  public_key: null,
  kem_public_key: null,
  usable: false,
  own_wrap: null,
  holders: [],
  admins: [],
};

/** The answers for somebody who runs the section Serra. */
const leading = (change: Routes = {}): Routes => ({
  [`GET ${T}`]: { ...team, role: "athlete", leads: [ids.long] },
  [`GET ${T}/members`]: people,
  [`GET ${T}/sections`]: sections,
  [`GET ${T}/sections/${ids.long}/members`]: inside,
  [`GET ${KEY}`]: noKey,
  ...change,
});
const asAdmin = (change: Routes = {}): Routes =>
  leading({ "GET /auth/me": me("admin"), [`GET ${T}`]: team, ...change });

test("an admin of the team makes, changes, and deletes sections, and chooses who runs them", async () => {
  let taken = true;
  const app = await open(
    `${teamPath}/gerir/seccoes`,
    asAdmin({
      [`POST ${T}/sections`]: () =>
        taken
          ? new Reply(409, "name_taken", "Já existe uma secção com este nome.")
          : { ...sections[0] },
      [`PUT ${T}/sections/${ids.long}`]: {},
      [`DELETE ${T}/sections/${ids.long}`]: undefined,
      [`PUT ${ROWS}/${ids.rui}`]: undefined,
      [`PUT ${ROWS}/${ids.ana}`]: undefined,
      [`PUT ${ROWS}/${ids.third}`]: undefined,
      [`DELETE ${ROWS}/${ids.rui}`]: undefined,
    }),
  );
  assert.ok(screen.getByRole("link", { name: /Alcatrão/ }));
  await press("Criar secção");
  await press("Cancelar");
  await press("Criar secção");
  fill({ "Nome da secção": "Serra", Tipo: "other" });
  await press("Criar secção");
  await see("Já existe uma secção com este nome.");
  assert.deepEqual(app.sent(`POST ${T}/sections`), [{ name: "Serra", kind: "other" }]);
  taken = false;
  await press("Criar secção");
  // The page of the new section is where its admins are chosen.
  assert.equal(app.place(), `${teamPath}/gerir/seccoes/${ids.long}`);
  const admins = section("Administração");
  await press("Acrescentar administrador", admins);
  assert.deepEqual(
    [...control("Pessoa", admins).querySelectorAll("option")].map((item) => item.textContent),
    ["Rui", "Eva"],
  );
  await press("Dar administração", admins);
  assert.deepEqual(app.sent(`PUT ${ROWS}/${ids.rui}`), [{ role: "admin" }]);
  window.confirm = () => true;
  await press("Passar a atleta na secção: Ana");
  assert.deepEqual(app.sent(`PUT ${ROWS}/${ids.ana}`), [{ role: "athlete" }]);
  await press("Tirar Rui da secção");
  assert.equal(app.sent(`DELETE ${ROWS}/${ids.rui}`).length, 1);
  // Only Eva is still outside.
  assert.equal(control("Pessoa da equipa").value, ids.third);
  await press("Juntar à secção");
  assert.deepEqual(app.sent(`PUT ${ROWS}/${ids.third}`), [{ role: "athlete" }]);
  const edit = section("Nome e tipo");
  fill({ "Nome da secção": "Montanha" }, edit);
  await press("Guardar secção", edit);
  assert.deepEqual(app.sent(`PUT ${T}/sections/${ids.long}`), [
    { name: "Montanha", kind: "trail" },
  ]);
  await press("Apagar secção", edit);
  assert.equal(app.sent(`DELETE ${T}/sections/${ids.long}`).length, 1);
  assert.equal(app.place(), `${teamPath}/gerir/seccoes`);
});

test("a team without sections reads what they are for", async () => {
  await open(`${teamPath}/gerir/seccoes`, asAdmin({ [`GET ${T}/sections`]: [] }));
  await see("A equipa ainda não tem secções");
  await open(`${teamPath}/gerir/seccoes/${ids.rui}`, asAdmin());
  await see("Página não encontrada");
});

test("somebody from outside becomes an admin of a section by mail", async () => {
  const app = await open(
    `${teamPath}/gerir/seccoes/${ids.long}`,
    asAdmin({ [`POST ${T}/invitations`]: {}, [`GET ${ROWS}`]: [] }),
  );
  await see("Ainda ninguém. Por agora decide quem administra a equipa.");
  const admins = section("Administração");
  await press("Acrescentar administrador", admins);
  await press("Convidar por e-mail", admins);
  await press("Cancelar", admins);
  await press("Acrescentar administrador", admins);
  await press("Convidar por e-mail", admins);
  fill({ "E-mail": "novo@example.org" }, admins);
  await press("Enviar convite", admins);
  await see("O convite já vai a caminho.");
  assert.deepEqual(app.sent(`POST ${T}/invitations`), [
    { email: "novo@example.org", role: "athlete", section_id: ids.long, section_role: "admin" },
  ]);
});

test("a member joins and leaves a section, and changes nobody else", async () => {
  const app = await open(
    `${teamPath}/membros`,
    leading({
      [`GET ${T}`]: { ...team, role: "athlete" },
      [`GET ${T}/sections`]: [{ ...sections[0], role: "athlete" }, sections[1]],
      [`GET ${T}/sections/${ids.short}/members`]: [],
      [`PUT ${T}/sections/${ids.short}/members/${ids.ana}`]: undefined,
      [`DELETE ${T}/sections/${ids.long}/members/${ids.ana}`]: new Reply(500, "x", "Não deu."),
    }),
  );
  await press("Entrar na secção Alcatrão");
  assert.deepEqual(app.sent(`PUT ${T}/sections/${ids.short}/members/${ids.ana}`), [
    { role: "athlete" },
  ]);
  await press("Sair da secção Serra");
  await see("Não deu.");
  await press("Ver as pessoas da secção Serra");
  assert.equal(screen.queryByText("Tirar"), null);
  await press("Fechar as pessoas da secção Serra");
  await press("Ver as pessoas da secção Alcatrão");
  await see("Ainda ninguém.");
  assert.equal(screen.queryByText("Gerir"), null);
});

test("an admin of a section runs its people, and no other section", async () => {
  const app = await open(
    `${teamPath}/gerir/seccoes`,
    leading({
      [`GET ${ROWS}`]: [...inside, { user_id: ids.third, alias: "Eva", role: "admin" }],
      [`PUT ${ROWS}/${ids.rui}`]: undefined,
    }),
  );
  assert.equal(screen.queryByText("Criar secção"), null);
  assert.equal(screen.queryByText("Alcatrão"), null);
  assert.equal(screen.queryByRole("link", { name: "Pessoas" }), null);
  await press(/^Serra/);
  assert.ok(screen.getByRole("button", { name: "Tirar Rui da secção" }));
  // Only the team, or the person, ends the rights of an admin.
  assert.equal(screen.queryByRole("button", { name: "Tirar Eva da secção" }), null);
  assert.equal(screen.queryByRole("button", { name: "Passar a atleta na secção: Eva" }), null);
  assert.ok(screen.getByRole("button", { name: "Passar a atleta na secção: Ana" }));
  // Everybody is inside, so there is nobody to add.
  assert.equal(screen.queryByText("Juntar à secção"), null);
  assert.equal(screen.queryByText("Apagar secção"), null);
  await press("Acrescentar administrador");
  await press("Dar administração");
  assert.deepEqual(app.sent(`PUT ${ROWS}/${ids.rui}`), [{ role: "admin" }]);
  await open(`${teamPath}/gerir/seccoes/${ids.short}`, leading());
  await see("Página não encontrada");
});

test("an admin of a section invites into it, and into nothing else", async () => {
  const waiting = {
    id: ids.other,
    email: "eva@example.org",
    role: "athlete",
    section_id: ids.long,
    section_role: "admin",
    expires_at: inDays(5),
    state: "sent",
  };
  const app = await open(
    `${teamPath}/gerir/convites`,
    leading({ [`GET ${T}/invitations`]: [waiting], [`POST ${T}/invitations`]: {} }),
  );
  assert.equal(screen.queryByText("Toda a equipa"), null);
  const box = section("Convidar para Serra");
  fill({ "E-mail": "novo@example.org" }, box);
  await press("Convidar", box);
  await press("Enviar de novo o convite de eva@example.org");
  assert.deepEqual(app.sent(`POST ${T}/invitations`), [
    { email: "novo@example.org", role: "athlete", section_id: ids.long, section_role: "athlete" },
    { email: "eva@example.org", role: "athlete", section_id: ids.long, section_role: "admin" },
  ]);
});

test("scores and criteria are of one section, and an admin of two chooses it", async () => {
  const own = `${T}/sections/${ids.long}`;
  const app = await open(
    `${teamPath}/gerir/criterios`,
    asAdmin({
      [`GET ${T}/ranking`]: ranking,
      [`GET ${own}/ranking`]: ranking,
      "GET /scoring/presets": [scoring],
      [`PUT ${own}/scoring`]: scoring,
    }),
  );
  await see(/Uma secção nova começa com estes critérios/);
  await press("Serra");
  assert.ok(app.place().endsWith(`seccao=${ids.long}`));
  assert.ok(section("Critérios de Serra"));
  await press("Guardar critérios");
  await see("Critérios guardados.");
  assert.equal(app.sent(`PUT ${own}/scoring`).length, 1);
});

test("the races of a year show who would come back", async () => {
  const review = {
    race_id: ids.race,
    name: "Trail da Serra Fictícia",
    start_date: "2026-05-02",
    section_id: ids.long,
    runners: 4,
    yes: 2,
    maybe: 0,
    no: 1,
    average: 4.5,
  };
  const quiet = {
    ...review,
    race_id: ids.other,
    name: "Prova Calada",
    yes: 0,
    no: 0,
    average: null,
  };
  let rows: unknown[] = [review, quiet];
  await open(
    `${teamPath}/gerir/provas/proxima-epoca`,
    leading({ [`GET ${T}/reviews`]: () => rows }),
  );
  await see(/Voltavam: Sim 2 · Talvez 0 · Não 1\. Responderam 3 de 4 atletas\./);
  await see("Responderam 0 de 4 atletas.");
  assert.equal(screen.getAllByRole("img", { name: /em 5$/ }).length, 1);
  rows = [];
  await press("Ano anterior");
  await see("Sem provas feitas neste ano");
});

test("old addresses still lead to the pages", async () => {
  for (const [old, now] of [
    ["descobrir?q=rio", "gerir/provas?q=rio"],
    ["pontuacao", "gerir/criterios"],
    ["orcamento?ano=2026", "gerir/orcamento?ano=2026"],
    ["reembolsos", "gerir/reembolsos"],
    ["historico", "gerir/historico"],
    ["gerir", "gerir/provas"],
  ] as const) {
    const app = await open(`${teamPath}/${old}`, asAdmin());
    assert.equal(app.place(), `${teamPath}/${now}`);
  }
  const athlete = { [`GET ${T}`]: { ...team, role: "athlete" } };
  const app = await open(`${teamPath}/descobrir`, athlete);
  assert.equal(app.place(), `${teamPath}?vista=votar`);
  assert.equal((await open("/conta")).place(), "/perfil");
});

const RACE = `${teamPath}/provas/${ids.race}`;
const raceRoutes = (section_id: string | null, change: Routes = {}) =>
  leading({
    [`GET ${T}/races/${ids.race}`]: race,
    [`GET ${T}/season/${ids.race}`]: { ...seasonRace, terms: { ...terms, section_id } },
    [`GET ${T}/races/${ids.race}/ratings`]: { average: null, items: [] },
    [`GET ${T}/races/${ids.race}/changes`]: [],
    [`GET ${T}/season/${ids.race}/trips`]: [],
    [`PUT ${T}/season/${ids.race}`]: {},
    ...change,
  });

test("an admin of a section decides about its races and no others", async () => {
  const app = await open(RACE, raceRoutes(ids.long));
  assert.ok(screen.getByRole("link", { name: "Gerir inscrições" }));
  const panel = section("Decisão da equipa");
  assert.deepEqual(
    [...control("Secção", panel).querySelectorAll("option")].map((item) => item.textContent),
    ["Serra"],
  );
  await press("Guardar", panel);
  const [body] = app.sent(`PUT ${T}/season/${ids.race}`) as [{ section_id: string }];
  assert.equal(body.section_id, ids.long);
  for (const other of [null, ids.short]) {
    await open(RACE, raceRoutes(other));
    assert.equal(screen.queryByText("Decisão da equipa"), null);
    assert.equal(screen.queryByText("Gerir inscrições"), null);
  }
  // A race that nobody chose yet can come into the section.
  await open(
    RACE,
    raceRoutes(null, { [`GET ${T}/season/${ids.race}`]: new Reply(404, "not_found") }),
  );
  assert.ok(section("Decisão da equipa"));
});

test("an admin of the team gives a race to a section, or to everybody", async () => {
  const app = await open(
    RACE,
    raceRoutes(ids.short, { "GET /auth/me": me("admin"), [`GET ${T}`]: team }),
  );
  const panel = section("Decisão da equipa");
  assert.equal(control("Secção", panel).value, ids.short);
  fill({ Secção: "" }, panel);
  await press("Guardar", panel);
  const [body] = app.sent(`PUT ${T}/season/${ids.race}`) as [{ section_id: string | null }];
  assert.equal(body.section_id, null);
});

test("an admin of a section reaches the pages of its races, and an athlete does not", async () => {
  const budget = { races: [], athletes: [] };
  const app = await open(`${teamPath}/gerir/orcamento`, leading({ [`GET ${T}/budget`]: budget }));
  await see("Sem custos neste ano");
  const asked = app.server.calls.filter((call) => call.name === `GET ${T}/budget`);
  assert.equal(asked[0]?.query.get("section_id"), ids.long);
  assert.equal(screen.queryByText("Toda a equipa"), null);
  await open(`${teamPath}/historico`, leading());
  await see("Página não encontrada");
  await open(
    `${teamPath}/gerir/orcamento`,
    leading({ [`GET ${T}`]: { ...team, role: "athlete" } }),
  );
  await see("Página não encontrada");
  await open(`/equipas/${ids.other}/gerir/orcamento`, leading());
  await see("Página não encontrada");
});

test("the budget of a section, and of the whole team", async () => {
  const seen: (string | null)[] = [];
  const app = await open(
    `${teamPath}/gerir/orcamento`,
    asAdmin({
      [`GET ${T}/budget`]: ({ query }: { query: URLSearchParams }) => {
        seen.push(query.get("section_id"));
        return { races: [], athletes: [] };
      },
    }),
  );
  fill({ Secção: ids.short });
  await see("Sem custos neste ano");
  assert.deepEqual(seen, [null, ids.short]);
  assert.ok(app.place().endsWith(`seccao=${ids.short}`));
});

test("the season shows one section, with its name on each race", async () => {
  const season = [
    { race: card, terms: { ...terms, section_id: ids.long }, going: 0, mine: null },
    { race: { ...card, id: ids.other, name: "Prova de Todos" }, terms, going: 0, mine: null },
  ];
  const year = card.start_date.slice(0, 4);
  await open(
    teamPath,
    leading({
      [`GET ${T}/season`]: ({ query }: { query: URLSearchParams }) =>
        query.get("year") === year ? season : [],
    }),
  );
  const titles = () => screen.getAllByRole("heading", { level: 3 }).map((item) => item.textContent);
  assert.equal(titles().length, 2);
  fill({ Secção: ids.long });
  assert.deepEqual(titles(), ["Trail da Serra Fictícia"]);
  fill({ Secção: ids.short });
  await see("Sem provas nesta lista");
  // The section of an old link is gone.
  await open(`${teamPath}?seccao=${ids.rui}`, leading({ [`GET ${T}/season`]: [] }));
  assert.equal(control("Secção").value, "");
  await see(/Escolhe provas no calendário/);
});

test("an admin of a section makes its key, and only the team goes back to the one of the team", async () => {
  const { open: vault, server } = await vaultOf();
  const owner = { teamId: ids.team, sectionId: ids.long };
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(vault) }, 1, undefined, owner);
  let key: unknown = noKey;
  const page = `${teamPath}/gerir/seccoes/${ids.long}`;
  const routes = {
    ...vaultRoutes(server),
    [`GET ${KEY}`]: () => key,
    [`POST ${KEY}`]: ({ body }: { body: Schemas["SectionKeyBody"] }) => {
      const { public_key, kem_public_key, wraps, version } = body;
      key = { ...view, version, public_key, kem_public_key, own_wrap: wraps[0]!.sealed };
      return key;
    },
    [`DELETE ${KEY}`]: () => {
      key = { ...noKey, version: 1 };
    },
  };
  const app = await open(page, leading(routes));
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await see(/A secção usa a chave da equipa/);
  await press("Criar chave da secção");
  await see(/tirada da tua cópia/);
  assert.equal(screen.queryByText("Voltar à chave da equipa"), null);
  const saved = (app.sent("PUT /me/vault") as { backup: VaultDocument }[]).at(-1)!;
  const content = (await openContent(saved.backup, vault.key)) as OpenVault["content"];
  assert.deepEqual(Object.keys(content.trusted_sections ?? {}), [ids.long]);
  assert.deepEqual(content.trusted, {});
  await forgetVault(ids.ana);

  window.confirm = () => true;
  await open(page, asAdmin({ ...routes, ...vaultRoutes(server) }));
  fill({ "Palavra-passe do cofre": PHRASE });
  await press("Abrir");
  await press("Voltar à chave da equipa");
  await see(/A secção usa a chave da equipa/);
  await forgetVault(ids.ana);
});
