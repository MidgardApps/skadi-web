import assert from "node:assert/strict";
import test from "node:test";
import { screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { today } from "../../format.ts";
import { gpxFile, line, tcxFile } from "../../test/activities.ts";
import { fill, open, press, Reply, section, see, until } from "../../test/app.tsx";
import {
  card,
  enrollment,
  ids,
  me,
  race,
  sections,
  seasonRace,
  terms,
  teamPath,
} from "../../test/data.ts";

const L = `/teams/${ids.team}/league`;
const PAGE = `${teamPath}/liga`;
const DAY = "2027-05-09";
const RUN = "00000000-0000-4000-8000-000000000aa1";

const league = (joined: boolean): Schemas["LeagueView"] => ({
  joined,
  consent: { version: 1, text: "A equipa vê as tuas corridas." },
});

const training: Schemas["RunView"] = {
  id: RUN,
  user_id: ids.ana,
  day: DAY,
  surface: "trail",
  distance_m: 10_000,
  climb_m: 500,
  seconds: 4000,
  moving_seconds: 3900,
  descent_m: 480,
  race_id: null,
  race_name: null,
  hidden_reason: null,
};
const raced: Schemas["RunView"] = {
  ...training,
  id: "00000000-0000-4000-8000-000000000aa2",
  race_id: ids.race,
  race_name: "Trail da Serra Fictícia",
  hidden_reason: "O percurso não é o da prova.",
};
const boards: Schemas["Board"][] = [
  {
    key: "distance",
    places: [
      { rank: 1, user_id: ids.rui, alias: "Rui", value: 120_500 },
      { rank: 2, user_id: ids.ana, alias: "Ana", value: 80_000 },
    ],
  },
  { key: "climb", places: [{ rank: 1, user_id: ids.ana, alias: "Ana", value: 2500 }] },
  { key: "fastest_10k", places: [{ rank: 1, user_id: ids.ana, alias: "Ana", value: 2700 }] },
  { key: "trail_short", places: [{ rank: 1, user_id: ids.ana, alias: "Ana", value: 330 }] },
  { key: "runs", places: [{ rank: 1, user_id: ids.ana, alias: "Ana", value: 1 }] },
  { key: "weeks", places: [{ rank: 1, user_id: ids.ana, alias: "Ana", value: 3 }] },
  { key: "steepest", places: [{ rank: 1, user_id: ids.ana, alias: "Ana", value: 70 }] },
  { key: "later", places: [{ rank: 1, user_id: ids.ana, alias: "Ana", value: 5 }] },
];
const mine: Schemas["SeasonCard"] = {
  entry_id: ids.entry,
  race: { ...card, start_date: DAY },
  terms,
  mine: { ...enrollment, status: "confirmed" },
  going: 1,
  review_due: false,
};
const routes = {
  [`GET ${L}`]: league(true),
  [`GET ${L}/boards`]: [],
  [`GET ${L}/runs`]: [],
  [`GET /teams/${ids.team}/season`]: [mine],
};

test("the boards show the first places, by kind, time, and section", async () => {
  const app = await open(PAGE, {
    ...routes,
    [`GET /teams/${ids.team}/sections`]: sections,
    [`GET ${L}/boards`]: boards,
  });
  const box = section("Classificações");
  const places = () => within(box).getAllByRole("listitem");
  for (const [key, text] of [
    ["distance", "120,5 km"],
    ["climb", /^2\s?500 m$/],
    ["fastest_10k", "0:45:00"],
    ["trail_short", "5:30 /km"],
    ["runs", "1 corrida"],
    ["weeks", "3 semanas"],
    ["steepest", "70 m/km"],
    ["later", "5"],
  ] as const) {
    fill({ Classificação: key }, box);
    const list = [...box.querySelectorAll("ol")];
    assert.equal(list.length, 1, "one board at a time");
    assert.ok(within(list[0]!).getByText(text), key);
  }
  assert.ok(within(box).getByRole("heading", { name: "later" }));
  // The own best places are first, and each of them opens its board.
  const own = within(box).getByRole("list", { name: "Os teus melhores lugares" });
  assert.equal(within(own).getAllByRole("button").length, 4);
  await press(/^Rei ou rainha da montanha/, own);
  assert.match(app.place(), /quadro=climb/);
  assert.ok(places().some((item) => item.textContent?.includes("Ana (tu)")));
  const year = today().slice(0, 4);
  await press("Provas");
  fill({ Período: year, Secção: ids.long });
  await until(() => fill({ Mês: "5" }));
  await until(() => {
    const asked = app.server.calls.filter((call) => call.name === `GET ${L}/boards`);
    assert.equal(
      asked.at(-1)!.query.toString(),
      `kind=race&year=${year}&month=5&section_id=${ids.long}`,
    );
  });
});

test("nobody is in the league before accepting its text", async () => {
  const app = await open(PAGE, {
    ...routes,
    [`GET ${L}`]: league(false),
    [`PUT ${L}/me`]: undefined,
  });
  await see("Ainda não há corridas aqui");
  await see("A equipa vê as tuas corridas.");
  assert.equal(screen.queryByRole("region", { name: "Juntar uma corrida" }), null);
  app.server.table[`GET ${L}`] = league(true);
  fill({ "Li e aceito": true });
  await press("Entrar");
  assert.deepEqual(app.sent(`PUT ${L}/me`), [{ consent_version: 1 }]);
  assert.ok(section("Juntar uma corrida"));
});

test("leaving asks first, and deletes", async () => {
  const app = await open(PAGE, { ...routes, [`DELETE ${L}/me`]: undefined });
  window.confirm = () => false;
  await press("Sair e apagar");
  assert.equal(app.sent(`DELETE ${L}/me`).length, 0);
  window.confirm = () => true;
  await press("Sair e apagar");
  assert.equal(app.sent(`DELETE ${L}/me`).length, 1);
});

test("a training sends its numbers, and no course, hour, or heart rate", async () => {
  const app = await open(PAGE, { ...routes, [`POST ${L}/runs`]: training });
  await press("Ler ficheiro");
  await see("Escolhe um ficheiro.");
  const file = gpxFile(line({ seconds: 1800, speed: 3, climb: 0.05 }));
  fill({ "Ficheiro da corrida": new File([file], "treino.gpx") });
  await press("Ler ficheiro");
  await see("Melhores 5 km:");
  fill({ "O que foi": "" });
  await see(/o mapa e a hora ficam neste dispositivo/);
  await press("Enviar para a liga");
  await see("A corrida está na liga.");
  const [body] = app.sent(`POST ${L}/runs`) as [Schemas["TrainingBody"]];
  assert.deepEqual(Object.keys(body).sort(), [
    "best_1k",
    "best_5k",
    "climb_m",
    "day",
    "descent_m",
    "distance_m",
    "moving_seconds",
    "seconds",
    "surface",
  ]);
  assert.deepEqual([body.day, body.seconds, body.surface], [DAY, 1800, "trail"]);
  const sent = JSON.stringify(app.server.calls);
  assert.doesNotMatch(sent, /38\.8|08:30|151/);
});

test("a race sends its course, and the whole time", async () => {
  const PUT = `PUT ${L}/races/${ids.race}/me`;
  const app = await open(PAGE, { ...routes, [PUT]: raced });
  const file = gpxFile(line({ seconds: 1800, speed: 3 }));
  fill({ "Ficheiro da corrida": new File([file], "prova.gpx") });
  await press("Ler ficheiro");
  await see(/o mapa do percurso, que a equipa pode ver/);
  assert.ok(screen.getByText("Tempo total:"));
  await press("Enviar para a liga");
  await see("A corrida está na liga.");
  const [body] = app.sent(PUT) as [Schemas["RaceRunBody"]];
  assert.equal(body.seconds, 1800);
  assert.ok(body.track.length > 1 && body.track.length <= 300);
  assert.equal("surface" in body, false);
});

test("a run that is no race of the member can only be a training", async () => {
  const indoor = line({ seconds: 600, speed: 3 }).map((point) => ({
    ...point,
    latitude: null,
    longitude: null,
  }));
  await open(PAGE, routes);
  fill({ "Ficheiro da corrida": new File([tcxFile(indoor)], "passadeira.tcx") });
  await press("Ler ficheiro");
  await see("Tempo em movimento:");
  assert.equal(screen.queryByRole("option", { name: /^Prova:/ }), null);
  await press("Escolher outro ficheiro");
  const others = [
    { ...mine, mine: null },
    { ...mine, race: { ...mine.race, start_date: "2027-05-10" } },
  ];
  await open(PAGE, { ...routes, [`GET /teams/${ids.team}/season`]: others });
  const file = gpxFile(line({ seconds: 600, speed: 3 }));
  fill({ "Ficheiro da corrida": new File([file], "treino.gpx") });
  await press("Ler ficheiro");
  await see("Tempo em movimento:");
  assert.equal(screen.queryByRole("option", { name: /^Prova:/ }), null);
});

test("the server says why a run does not count, and the numbers stay", async () => {
  await open(PAGE, {
    ...routes,
    [`POST ${L}/runs`]: new Reply(409, "run_exists", "Já tens esta corrida."),
    [`GET /teams/${ids.team}/season`]: [],
  });
  const file = gpxFile(line({ seconds: 600, speed: 3 }));
  fill({ "Ficheiro da corrida": new File([file], "treino.gpx") });
  await press("Ler ficheiro");
  await press("Enviar para a liga");
  await see("Já tens esta corrida.");
  assert.ok(screen.getByText("Tempo em movimento:"));
});

test("a member sees the own runs, why one does not count, and deletes them", async () => {
  const app = await open(PAGE, {
    ...routes,
    [`GET ${L}/runs`]: [training, raced],
    [`DELETE ${L}/runs/${RUN}`]: undefined,
  });
  await see("O percurso não é o da prova.");
  assert.equal(
    screen.getByRole("link", { name: "Trail da Serra Fictícia" }).getAttribute("href"),
    `${teamPath}/provas/${ids.race}/resultados`,
  );
  assert.equal(screen.queryByRole("button", { name: "Não conta" }), null);
  window.confirm = () => true;
  await press(/^Apagar Treino/);
  assert.equal(app.sent(`DELETE ${L}/runs/${RUN}`).length, 1);
});

test("an admin takes a run out of the boards with a reason, and back", async () => {
  const hidden = (id: string) => `${L}/runs/${id}/hidden`;
  const member = (user_id: string, alias: string): Schemas["MemberView"] => ({
    user_id,
    alias,
    role: "athlete",
    joined_at: "2026-01-01T00:00:00Z",
    email: null,
    owner: false,
  });
  const app = await open(PAGE, {
    ...routes,
    "GET /auth/me": me("admin"),
    [`GET /teams/${ids.team}/members`]: [member(ids.ana, "Ana"), member(ids.rui, "Rui")],
    [`GET ${L}/runs`]: [
      { ...training, user_id: ids.rui },
      { ...raced, user_id: ids.rui },
    ],
    [`PUT ${hidden(RUN)}`]: undefined,
    [`DELETE ${hidden(raced.id)}`]: undefined,
  });
  fill({ Atleta: ids.rui });
  await until(() => {
    const asked = app.server.calls.filter((call) => call.name === `GET ${L}/runs`);
    assert.equal(asked.at(-1)!.query.get("user_id"), ids.rui);
  });
  await see(/^Treino/);
  assert.equal(screen.queryByRole("button", { name: /^Apagar Treino/ }), null);
  await press("Não conta");
  await press("Cancelar");
  await press("Não conta");
  fill({ "Porque não conta": "Foi de bicicleta." });
  await press("Tirar das classificações");
  assert.deepEqual(app.sent(`PUT ${hidden(RUN)}`), [{ reason: "Foi de bicicleta." }]);
  await press("Voltar a contar");
  assert.equal(app.sent(`DELETE ${hidden(raced.id)}`).length, 1);
});

test("the results of a race show the courses that members brought", async () => {
  const track: [number, number][] = [
    [38.8, -9.4],
    [38.81, -9.41],
  ];
  const run = { distance_m: 15_100, climb_m: 610, seconds: 5400, track };
  await open(`${teamPath}/provas/${ids.race}/resultados`, {
    [`GET /teams/${ids.team}/races/${ids.race}`]: {
      ...race,
      facts: { ...race.facts, start_date: "2026-01-11" },
    },
    [`GET /teams/${ids.team}/season/${ids.race}`]: seasonRace,
    [`GET /teams/${ids.team}/races/${ids.race}/results`]: [],
    [`GET ${L}/races/${ids.race}/runs`]: [
      { user_id: ids.ana, alias: "Ana", ...run },
      { user_id: ids.rui, alias: "Rui", ...run, seconds: 6000 },
    ],
  });
  const box = section("Percurso");
  assert.ok(within(box).getByText("1:30:00"));
  await press("Mostrar mapa", box);
  assert.ok(await screen.findByRole("application", { name: "Percurso de Ana" }));
  await until(() => assert.ok(box.querySelector(".race-course")));
  fill({ "Corrida de": ids.rui }, box);
  await see("1:40:00");
  await until(() =>
    assert.ok(
      screen.getByRole("application", { name: "Percurso de Rui" }).querySelector(".race-course"),
    ),
  );
});
