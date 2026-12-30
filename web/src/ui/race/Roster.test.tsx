import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, render, screen } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { race } from "../../test/data.ts";
import { Roster } from "./Roster.tsx";

const entryOf = (runners: object[]) => ({ runners }) as unknown as Schemas["SeasonRace"];

test("a race without runners invites the first one, and a cancelled runner is not counted", () => {
  cleanup();
  render(
    <Roster
      race={race}
      entry={entryOf([{ user_id: "1", alias: "Rui", status: "cancelled", distance_name: "10 km" }])}
    />,
  );
  assert.ok(screen.getByText(/Ainda ninguém/));
  assert.equal(screen.queryByText("Rui"), null);
  cleanup();
});

test("runners are listed by distance, and one without a distance is named so", () => {
  cleanup();
  render(
    <Roster
      race={race}
      entry={entryOf([
        { user_id: "1", alias: "Ana", status: "confirmed", distance_name: "21 km" },
        { user_id: "2", alias: "Rui", status: "confirmed", distance_name: "" },
        {
          user_id: "3",
          alias: "Eva",
          status: "confirmed",
          distance_id: race.facts.distances?.[0]?.id,
          distance_name: "Curta",
        },
      ])}
    />,
  );
  assert.ok(screen.getByText("Quem vai? (3)"));
  assert.ok(screen.getByText("21 km"));
  assert.ok(screen.getByText("Distância por escolher"));
  assert.ok(screen.getByText("Curta · D+ 600 m"));
  assert.ok(screen.getByText("Rui", { exact: false }));
  cleanup();
});
