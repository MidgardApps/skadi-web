import assert from "node:assert/strict";
import test from "node:test";
import { screen } from "@testing-library/react";

import { control, fill, open, press, Reply, section, see, type Routes } from "../../test/app.tsx";
import {
  card,
  ids,
  inDays,
  me,
  race,
  seasonRace,
  sections,
  team,
  teamPath,
  terms,
} from "../../test/data.ts";

const T = `/teams/${ids.team}`;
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

/** The answers for somebody who runs the section Serra. */
const leading = (change: Routes = {}): Routes => ({
  [`GET ${T}`]: { ...team, role: "athlete", leads: [ids.long] },
  [`GET ${T}/members`]: people,
  [`GET ${T}/sections`]: sections,
  [`GET ${T}/sections/${ids.long}/members`]: inside,
  ...change,
});
const asAdmin = (change: Routes = {}): Routes =>
  leading({ "GET /auth/me": me("admin"), [`GET ${T}`]: team, ...change });

test("an admin of the team makes, changes, and deletes sections, and chooses who runs them", async () => {
  const app = await open(
    `${teamPath}/membros`,
    asAdmin({
      [`POST ${T}/sections`]: new Reply(409, "name_taken", "Já existe uma secção com este nome."),
      [`PUT ${T}/sections/${ids.long}`]: {},
      [`DELETE ${T}/sections/${ids.long}`]: undefined,
      [`PUT ${T}/sections/${ids.long}/members/${ids.rui}`]: undefined,
      [`PUT ${T}/sections/${ids.long}/members/${ids.ana}`]: undefined,
      [`PUT ${T}/sections/${ids.long}/members/${ids.third}`]: undefined,
      [`DELETE ${T}/sections/${ids.long}/members/${ids.rui}`]: undefined,
    }),
  );
  const box = section("Secções");
  fill({ "Nome da secção": "Serra", Tipo: "other" }, box);
  await press("Criar secção", box);
  await see("Já existe uma secção com este nome.");
  assert.deepEqual(app.sent(`POST ${T}/sections`), [{ name: "Serra", kind: "other" }]);
  await press("Ver as pessoas da secção Serra");
  await press("Dar administração da secção a Rui");
  await press("Passar a atleta na secção: Ana");
  await press("Tirar Rui da secção");
  assert.deepEqual(app.sent(`PUT ${T}/sections/${ids.long}/members/${ids.rui}`), [
    { role: "admin" },
  ]);
  assert.deepEqual(app.sent(`PUT ${T}/sections/${ids.long}/members/${ids.ana}`), [
    { role: "athlete" },
  ]);
  assert.equal(app.sent(`DELETE ${T}/sections/${ids.long}/members/${ids.rui}`).length, 1);
  // Only Eva is still outside.
  assert.equal(control("Pessoa da equipa").value, ids.third);
  await press("Juntar à secção");
  assert.deepEqual(app.sent(`PUT ${T}/sections/${ids.long}/members/${ids.third}`), [
    { role: "athlete" },
  ]);
  const form = screen.getByRole("button", { name: "Guardar secção" }).closest("form")!;
  fill({ "Nome da secção": "Montanha" }, form);
  await press("Guardar secção");
  assert.deepEqual(app.sent(`PUT ${T}/sections/${ids.long}`), [
    { name: "Montanha", kind: "trail" },
  ]);
  await press("Apagar secção");
  assert.equal(app.sent(`DELETE ${T}/sections/${ids.long}`).length, 1);
  await press("Fechar as pessoas da secção Serra");
  assert.equal(screen.queryByText("Guardar secção"), null);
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
  assert.equal(screen.queryByText("Dar administração"), null);
  assert.equal(screen.queryByText("Juntar à secção"), null);
  await press("Ver as pessoas da secção Alcatrão");
  await see("Ainda ninguém.");
  assert.equal(screen.queryByText("Criar secção"), null);
  assert.equal(screen.queryByText("Orçamento"), null);
});

test("an admin of a section takes athletes in and out, but does not choose admins", async () => {
  await open(
    `${teamPath}/membros`,
    leading({
      [`GET ${T}/sections/${ids.long}/members`]: [
        ...inside,
        { user_id: ids.third, alias: "Eva", role: "admin" },
      ],
    }),
  );
  await press("Ver as pessoas da secção Serra");
  assert.ok(screen.getByRole("button", { name: "Tirar Rui da secção" }));
  assert.equal(screen.queryByRole("button", { name: "Tirar Eva da secção" }), null);
  assert.equal(screen.queryByText("Dar administração"), null);
  // Everybody is inside, so there is nobody to add.
  assert.equal(screen.queryByText("Juntar à secção"), null);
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
  const app = await open(`${teamPath}/orcamento`, leading({ [`GET ${T}/budget`]: budget }));
  await see("Sem custos neste ano");
  const asked = app.server.calls.filter((call) => call.name === `GET ${T}/budget`);
  assert.equal(asked[0]?.query.get("section_id"), ids.long);
  assert.equal(screen.queryByText("Toda a equipa"), null);
  await open(`${teamPath}/historico`, leading());
  await see("Página não encontrada");
  await open(`${teamPath}/orcamento`, leading({ [`GET ${T}`]: { ...team, role: "athlete" } }));
  await see("Página não encontrada");
  await open(`/equipas/${ids.other}/orcamento`, leading());
  await see("Página não encontrada");
});

test("the budget of a section, and of the whole team", async () => {
  const seen: (string | null)[] = [];
  const app = await open(
    `${teamPath}/orcamento`,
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
