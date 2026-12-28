import assert from "node:assert/strict";
import test from "node:test";
import { screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { fill, open, press, section, see, settle, type Routes } from "../../test/app.tsx";
import { ids, me, race, seasonRace, teamPath } from "../../test/data.ts";

const T = `/teams/${ids.team}`;
const PAGE = `${teamPath}/circuitos`;
const RACE = `${teamPath}/provas/${ids.race}`;
const CUP = "Troféu das Aldeias";

const result = (
  who: string,
  alias: string,
  change: Partial<Schemas["ResultView"]> = {},
): Schemas["ResultView"] => ({
  id: crypto.randomUUID(),
  race_id: ids.race,
  user_id: who,
  alias,
  distance_name: "",
  distance_km: 12,
  elevation_gain_m: null,
  outcome: "finished",
  seconds: 4000,
  overall_rank: 12,
  gender_rank: null,
  category_rank: null,
  category: "",
  finishers: null,
  link: null,
  confirmed: true,
  ...change,
});

const season: Schemas["CircuitSeason"] = {
  races: [
    { race_id: ids.race, name: "Trail Um", day: "2027-01-11" },
    { race_id: ids.other, name: "Trail Dois", day: "2027-02-11" },
  ],
  athletes: [
    {
      user_id: ids.rui,
      alias: "Rui",
      results: [
        result(ids.rui, "Rui"),
        result(ids.rui, "Rui", { race_id: ids.other, overall_rank: null, seconds: 5000 }),
      ],
    },
    {
      user_id: ids.ana,
      alias: "Ana",
      results: [result(ids.ana, "Ana", { outcome: "dnf", seconds: null, overall_rank: null })],
    },
  ],
};

test("a circuit shows its races and what each athlete did", async () => {
  const app = await open(PAGE, {
    [`GET ${T}/circuits`]: [
      { name: CUP, years: [2027, 2026] },
      { name: "Desafio", years: [2025] },
    ],
    [`GET ${T}/circuits/results`]: ({ query }: { query: URLSearchParams }) =>
      query.get("name") === CUP && query.get("year") === "2027"
        ? season
        : { races: season.races, athletes: [] },
  });
  const rows = within(section(`${CUP}, 2027`)).getAllByRole("row");
  assert.deepEqual(
    rows.map((row) => [...row.children].map((item) => item.textContent)),
    [
      ["Prova", "Rui2 provas", "Ana0 provas"],
      ["Trail Um11/01/2027", "1:06:40 (12.º)", "Desistiu"],
      ["Trail Dois11/02/2027", "1:23:20", "—"],
    ],
  );
  fill({ Ano: "2026" });
  await settle();
  await see(/Ainda não há resultados confirmados/);
  fill({ Circuito: "Desafio" });
  await settle();
  assert.ok(section("Desafio, 2025"));
  assert.match(app.place(), /nome=Desafio/);
});

test("a team without circuits reads how one gets here", async () => {
  await open(PAGE, { [`GET ${T}/circuits`]: [] });
  await see("Ainda não há circuitos");
});

const onRace = (change: Routes): Routes => ({
  [`GET ${T}/races/${ids.race}`]: race,
  [`GET ${T}/season/${ids.race}`]: seasonRace,
  ...change,
});
const NAMES = `${T}/races/${ids.race}/circuits`;

test("an admin gives a race circuits of the team", async () => {
  const held: Schemas["RaceCircuits"] = { calendar: [CUP], team: [] };
  const app = await open(
    RACE,
    onRace({
      "GET /auth/me": me("admin"),
      [`GET ${NAMES}`]: () => ({ ...held }),
      [`PUT ${NAMES}`]: ({ body }: { body: unknown }) => {
        held.team = (body as Schemas["CircuitNames"]).names;
        return held;
      },
    }),
  );
  const box = section("Circuitos");
  assert.equal(
    within(box).getByRole("link", { name: CUP }).getAttribute("href"),
    `${PAGE}?nome=${encodeURIComponent(CUP)}`,
  );
  await press("Mudar os circuitos da equipa");
  fill({ "Circuitos da equipa": "a\nb\nc\nd\ne\nf\ng" }, box);
  await press("Guardar", box);
  await see(/no máximo 6/);
  fill({ "Circuitos da equipa": " Desafio \n\nTaça" }, box);
  await press("Guardar", box);
  assert.deepEqual(app.sent(`PUT ${NAMES}`), [{ names: ["Desafio", "Taça"] }]);
  assert.ok(within(box).getByRole("link", { name: "Taça" }));
  await press("Mudar os circuitos da equipa");
  await press("Cancelar", box);
  assert.equal(within(box).queryByRole("textbox"), null);
});

test("an athlete sees circuits only where there are some", async () => {
  await open(RACE, onRace({ [`GET ${NAMES}`]: { calendar: [], team: [] } }));
  assert.equal(screen.queryByRole("region", { name: "Circuitos" }), null);
  await open(RACE, onRace({ [`GET ${NAMES}`]: { calendar: [], team: ["Desafio"] } }));
  assert.equal(within(section("Circuitos")).queryByRole("button"), null);
  await open(
    RACE,
    onRace({ "GET /auth/me": me("admin"), [`GET ${NAMES}`]: { calendar: [], team: [] } }),
  );
  await see(/não junta esta prova/);
});
