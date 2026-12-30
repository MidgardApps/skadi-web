import assert from "node:assert/strict";
import test from "node:test";

import { barOf, boardLook } from "./boards.ts";

const EFFORT = "Tempo por km de esforço: cada 100 m de subida contam como 1 km.";

/** Each board: its key, a number from the server, and what the page shows for them. */
const SHOWN: readonly [string, number, string, string, string?][] = [
  ["distance", 42_195, "Mais quilómetros", "42,2 km"],
  ["climb", 850, "Rei ou rainha da montanha", "850 m", "Desnível positivo."],
  ["fastest_1k", 215, "Quilómetro mais rápido", "0:03:35"],
  ["fastest_5k", 1200, "5 km", "0:20:00"],
  ["fastest_10k", 2500, "10 km", "0:41:40"],
  ["fastest_half", 5400, "Meia maratona", "1:30:00"],
  ["fastest_marathon", 11_405, "Maratona", "3:10:05"],
  ["road_other", 275, "Outras distâncias de estrada", "4:35 /km", "Ritmo médio."],
  ["trail_short", 300, "Trail até 21 km", "5:00 /km", EFFORT],
  ["trail_medium", 330, "Trail de 21 a 42 km", "5:30 /km", EFFORT],
  ["trail_long", 360, "Trail de 42 a 80 km", "6:00 /km", EFFORT],
  ["trail_ultra", 420, "Trail com mais de 80 km", "7:00 /km", EFFORT],
  ["longest", 30_000, "Corrida mais longa", "30 km"],
  ["runs", 1, "Mais corridas", "1 corrida"],
  ["runs", 12, "Mais corridas", "12 corridas"],
  ["weeks", 1, "Semanas seguidas", "1 semana", "Com pelo menos uma corrida."],
  ["weeks", 4, "Semanas seguidas", "4 semanas", "Com pelo menos uma corrida."],
  ["steepest", 60, "Corrida mais íngreme", "60 m/km", "Subida por quilómetro, a partir de 5 km."],
];

for (const [key, value, title, shown, help] of SHOWN) {
  test(`the board ${key} shows ${shown}`, () => {
    const look = boardLook(key);
    assert.deepEqual([look.title, look.show(value), look.help], [title, shown, help]);
  });
}

test("a board of a newer server shows its key and its number", () => {
  const look = boardLook("night_runs");
  assert.deepEqual([look.title, look.show(7.25)], ["night_runs", "7,3"]);
});

test("the first place has the full bar, and the others a part of it", () => {
  assert.equal(barOf("distance", 50, 50), 1);
  assert.equal(barOf("distance", 20, 50), 0.4);
  assert.equal(barOf("distance", 60, 50), 1);
  // A shorter time is the better one.
  assert.equal(barOf("time", 200, 200), 1);
  assert.equal(barOf("time", 400, 200), 0.5);
  assert.equal(barOf("time", 100, 200), 1);
  assert.equal(barOf("climb", 0, 0), 0);
});
