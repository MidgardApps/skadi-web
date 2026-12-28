/** Draw the course of a race with few points. A training never gets here. */

import { placeOf } from "./measure.ts";
import type { Point } from "./points.ts";

type Place = [number, number];

/** What the API takes. */
const MOST = 300;
/** Before the exact step, a long file is thinned out to this. */
const THIN = 5000;
const METRES = 111_320;

/** Return how far a place is from the line between two others, in metres. */
function away(place: Place, from: Place, to: Place): number {
  const wide = Math.cos((from[0] * Math.PI) / 180);
  const flat = ([lat, lon]: Place) =>
    [(lon - from[1]) * METRES * wide, (lat - from[0]) * METRES] as const;
  const [x, y] = flat(place);
  const [dx, dy] = flat(to);
  const length = dx * dx + dy * dy;
  const along = length ? Math.min(1, Math.max(0, (x * dx + y * dy) / length)) : 0;
  return Math.hypot(x - along * dx, y - along * dy);
}

/** Keep the places that are further from the line than a number of metres (Douglas and Peucker). */
function simplified(places: readonly Place[], metres: number): Place[] {
  const keep = new Set([0, places.length - 1]);
  const open: [number, number][] = [[0, places.length - 1]];
  for (let part = open.pop(); part; part = open.pop()) {
    const [first, last] = part;
    let [furthest, most] = [0, metres];
    for (let at = first + 1; at < last; at += 1) {
      const distance = away(places[at]!, places[first]!, places[last]!);
      if (distance > most) {
        [furthest, most] = [at, distance];
      }
    }
    if (furthest) {
      keep.add(furthest);
      open.push([first, furthest], [furthest, last]);
    }
  }
  return places.filter((_, at) => keep.has(at));
}

/** Return the course in at most 300 places, exact to about a metre. */
export function courseOf(points: readonly Point[]): Place[] {
  const all = points.map(placeOf).filter((place) => place !== null);
  const stride = Math.ceil(all.length / THIN);
  const thin = all.filter((_, at) => at % stride === 0 || at === all.length - 1);
  let course = thin;
  for (let metres = 5; course.length > MOST; metres *= 2) {
    course = simplified(thin, metres);
  }
  return course.map(([lat, lon]) => [Number(lat.toFixed(5)), Number(lon.toFixed(5))]);
}
