import assert from "node:assert/strict";
import test from "node:test";

import { climbText, distancesText, withClimb } from "./climb.ts";

const of = (km: number, gain?: number | null) => ({ distance_km: km, elevation_gain_m: gain });
// The space of a thousand in pt-PT is a hard one.
const plain = (text: string) => text.replaceAll(/\s/g, " ");

test("a trail race says that its climb is missing, and another race says nothing", () => {
  assert.equal(climbText(900, "road"), "D+ 900 m");
  assert.equal(climbText(null, "trail"), "D+ por anunciar");
  assert.equal(climbText(0, "road"), "");
  assert.equal(withClimb("Trail Longo", 900, "trail"), "Trail Longo · D+ 900 m");
  assert.equal(withClimb("10 km", undefined, "road"), "10 km");
  assert.equal(withClimb("10 km", undefined, undefined), "10 km");
});

test("each distance of a race has its own climb, and equal ones are said once", () => {
  assert.equal(distancesText([], "trail"), "Distâncias por anunciar");
  assert.equal(
    plain(distancesText([of(30, 1500), of(15, 600), of(15, 600), of(8)], "trail")),
    "8 km · 15 km (D+ 600 m) · 30 km (D+ 1500 m)",
  );
  assert.equal(
    distancesText([of(21, null), of(10), of(10)], "trail"),
    "10 · 21 km · D+ por anunciar",
  );
  assert.equal(distancesText([of(21.1), of(10)], "road"), "10 · 21,1 km");
});
