/** Work out the numbers of a run from its points. */

import { today } from "../format.ts";
import type { Point, Totals } from "./points.ts";

/** Metres per second. Nobody runs faster, so such a step is a jump of the GPS. */
const JUMP = 12.5;
/** Below this, somebody stands. A steep climb is slower than it looks. */
const STANDING = 0.4;
/** Seconds that a speed is taken over. A watch often repeats a distance, so one second alone says nothing. */
const WINDOW = 10;
/** Metres before and after a point that its height is averaged over. */
const SMOOTH = 20;
/** A rise below this is noise of the sensor. */
const RISE = 1.5;
/** How far the total of a watch may be from its own points before it is taken for a mistake. */
const TRUST = 0.05;
/** No run climbs more metres than this share of its length. */
const STEEPEST = 0.5;
const KM = 1000;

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
  descent_m: number;
  /** Seconds in motion. */
  moving: number;
  /** Seconds from the start to the end. */
  elapsed: number;
  bests: Bests;
  /** The seconds of each whole kilometre. They stay on the device. */
  splits: number[];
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

function marksOf(points: readonly Point[]): Mark[] {
  const marks: Mark[] = [];
  let metres = 0;
  let before: Point | null = null;
  for (const point of points) {
    if (before) {
      const seconds = point.time - before.time;
      if (seconds <= 0) {
        continue;
      }
      const step = stepOf(before, point);
      metres += step / seconds > JUMP ? 0 : step;
    }
    marks.push({ time: point.time, metres, altitude: point.altitude });
    before = point;
  }
  return marks;
}

/** Return a function that tells the metres at a moment. It only goes forward, which keeps a long run quick. */
function metresAt(marks: readonly Mark[]): (time: number) => number {
  let next = 1;
  return (time) => {
    while (next < marks.length - 1 && marks[next]!.time < time) {
      next += 1;
    }
    const [from, to] = [marks[next - 1]!, marks[next]!];
    const share = Math.min(1, Math.max(0, (time - from.time) / (to.time - from.time)));
    return from.metres + share * (to.metres - from.metres);
  };
}

/** Add up the seconds in motion. The speed of a step is the one of the seconds around it. */
function movingOf(marks: readonly Mark[]): number {
  const [behind, ahead] = [metresAt(marks), metresAt(marks)];
  const first = marks[0]!.time;
  const last = marks[marks.length - 1]!.time;
  let moving = 0;
  for (let index = 1; index < marks.length; index += 1) {
    const [from, to] = [marks[index - 1]!.time, marks[index]!.time];
    const middle = (from + to) / 2;
    const start = Math.max(first, middle - WINDOW / 2);
    const end = Math.min(last, middle + WINDOW / 2);
    if ((ahead(end) - behind(start)) / (end - start) >= STANDING) {
      moving += to - from;
    }
  }
  return moving;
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
function risesOf(heights: readonly number[]): number {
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

/** Return the seconds of each whole kilometre. */
function splitsOf(marks: readonly Mark[]): number[] {
  const ends: number[] = [marks[0]!.time];
  marks.forEach((mark, index) => {
    while (mark.metres >= ends.length * KM) {
      const before = marks[index - 1]!;
      const share = (ends.length * KM - before.metres) / (mark.metres - before.metres);
      ends.push(before.time + share * (mark.time - before.time));
    }
  });
  return ends.slice(1).map((end, index) => Math.round(end - ends[index]!));
}

/** Prefer the total of the watch, unless its own points say something else. */
function trusted(total: number | null | undefined, found: number): number {
  return total != null && Math.abs(total - found) <= Math.max(1, found * TRUST) ? total : found;
}

/** Prefer the height of the watch, which measures the air. It only has to be possible. */
function possible(total: number | null | undefined, found: number, metres: number): number {
  return total != null && total <= metres * STEEPEST ? total : found;
}

/** Work out the numbers of a run. */
export function measure(points: readonly Point[], totals: Totals | null = null): Measures {
  const marks = marksOf(points);
  const first = marks[0]!;
  const last = marks[marks.length - 1]!;
  const metres = trusted(totals?.metres, last.metres);
  const elapsed = Math.round(trusted(totals?.seconds, last.time - first.time));
  const heights = smoothed(marks);
  const falls = heights.map((height) => -height);
  const bests = Object.entries(EFFORTS).flatMap(([name, length]) => {
    const seconds = fastest(marks, length);
    return seconds === null ? [] : [[name, seconds] as const];
  });
  return {
    day: today(new Date(first.time * 1000)),
    distance_m: Math.round(metres),
    climb_m: Math.round(possible(totals?.climb, risesOf(heights), metres)),
    descent_m: Math.round(possible(totals?.descent, risesOf(falls), metres)),
    moving: Math.min(elapsed, Math.round(movingOf(marks))),
    elapsed,
    bests: Object.fromEntries(bests),
    splits: splitsOf(marks),
  };
}
