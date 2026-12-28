/** Work out the numbers of a run from its points. */

import { today } from "../format.ts";
import type { Point } from "./points.ts";

/** Metres per second. Nobody runs faster, so such a step is a jump of the GPS. */
const JUMP = 12.5;
/** Below this, somebody stands. A steep climb is slower than it looks. */
const STANDING = 0.4;
/** Metres before and after a point that its height is averaged over. */
const SMOOTH = 30;
/** A rise below this is noise of the sensor. */
const RISE = 3;

/** The lengths of the best efforts, in metres, by their name in the API. */
const EFFORTS = {
  best_1k: 1000,
  best_5k: 5000,
  best_10k: 10_000,
  best_half: 21_097.5,
  best_marathon: 42_195,
} as const;

type Bests = Partial<Record<keyof typeof EFFORTS, number>>;

/** Everything that the league needs from a file. */
export interface Measures {
  /** The day of the start in Portugal. */
  day: string;
  distance_m: number;
  climb_m: number;
  /** Seconds in motion, for a training. */
  moving: number;
  /** Seconds from the start to the end, for a race. */
  elapsed: number;
  bests: Bests;
}

const RADIUS = 6_371_000;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Return the metres between two places. */
export function between(a: readonly [number, number], b: readonly [number, number]): number {
  const half =
    Math.sin(radians(b[0] - a[0]) / 2) ** 2 +
    Math.cos(radians(a[0])) * Math.cos(radians(b[0])) * Math.sin(radians(b[1] - a[1]) / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(half)));
}

export function placeOf(point: Point): [number, number] | null {
  return point.latitude === null || point.longitude === null
    ? null
    : [point.latitude, point.longitude];
}

/** Return the length of a step: what the watch counted, or else the way between the places. */
function stepOf(from: Point, to: Point): number {
  if (from.metres !== null && to.metres !== null) {
    return Math.max(0, to.metres - from.metres);
  }
  const [start, end] = [placeOf(from), placeOf(to)];
  return start && end ? between(start, end) : 0;
}

/** A point with the metres before it. */
interface Mark {
  time: number;
  metres: number;
  altitude: number | null;
}

function marksOf(points: readonly Point[]): { marks: Mark[]; moving: number } {
  const marks: Mark[] = [];
  let metres = 0;
  let moving = 0;
  let before: Point | null = null;
  for (const point of points) {
    if (before) {
      const seconds = point.time - before.time;
      if (seconds <= 0) {
        continue;
      }
      const step = stepOf(before, point);
      const speed = step / seconds;
      metres += speed > JUMP ? 0 : step;
      moving += speed >= STANDING ? seconds : 0;
    }
    marks.push({ time: point.time, metres, altitude: point.altitude });
    before = point;
  }
  return { marks, moving };
}

/** Average the height over the metres around each point, so that noise of the sensor goes away. */
function smoothed(marks: readonly Mark[]): number[] {
  const known = marks.flatMap(({ metres, altitude }) =>
    altitude === null ? [] : [{ metres, altitude }],
  );
  let first = 0;
  let next = 0;
  let sum = 0;
  return known.map(({ metres }) => {
    while (next < known.length && known[next]!.metres <= metres + SMOOTH) {
      sum += known[next]!.altitude;
      next += 1;
    }
    while (known[first]!.metres < metres - SMOOTH) {
      sum -= known[first]!.altitude;
      first += 1;
    }
    return sum / (next - first);
  });
}

/** Add up the rises that are more than noise. */
function climbOf(marks: readonly Mark[]): number {
  const heights = smoothed(marks);
  let base = heights[0] ?? 0;
  let climb = 0;
  for (const height of heights) {
    if (height >= base + RISE) {
      climb += height - base;
      base = height;
    }
    base = Math.min(base, height);
  }
  return climb;
}

/** Find the fastest stretch of a length, with stops. */
function fastest(marks: readonly Mark[], metres: number): number | null {
  let best = Number.POSITIVE_INFINITY;
  let end = 0;
  for (const start of marks) {
    const goal = start.metres + metres;
    while (end < marks.length && marks[end]!.metres < goal) {
      end += 1;
    }
    const after = marks[end];
    if (!after) {
      break;
    }
    const before = marks[end - 1]!;
    const share = (goal - before.metres) / (after.metres - before.metres);
    best = Math.min(best, before.time + share * (after.time - before.time) - start.time);
  }
  return Number.isFinite(best) ? Math.ceil(best) : null;
}

/** Work out the numbers of a run. */
export function measure(points: readonly Point[]): Measures {
  const { marks, moving } = marksOf(points);
  const first = marks[0]!;
  const last = marks[marks.length - 1]!;
  const bests = Object.entries(EFFORTS).flatMap(([name, metres]) => {
    const seconds = fastest(marks, metres);
    return seconds === null ? [] : [[name, seconds] as const];
  });
  return {
    day: today(new Date(first.time * 1000)),
    distance_m: Math.round(last.metres),
    climb_m: Math.round(climbOf(marks)),
    moving: Math.round(moving),
    elapsed: Math.round(last.time - first.time),
    bests: Object.fromEntries(bests),
  };
}
