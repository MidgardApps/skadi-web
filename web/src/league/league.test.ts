import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import test from "node:test";

import { fitFile, gpxFile, line, tcxFile } from "../test/activities.ts";
import { courseOf } from "./course.ts";
import { between, measure } from "./measure.ts";
import type { Point } from "./points.ts";
import { readActivity } from "./read.ts";

const near = (value: number, wanted: number, slack: number) =>
  assert.ok(Math.abs(value - wanted) <= slack, `${value} is not near ${wanted}`);

test("the same run gives the same numbers from GPX, TCX, and FIT", async () => {
  const run = line({ seconds: 1800, speed: 3, climb: 0.05 });
  for (const file of [gpxFile(run), tcxFile(run), fitFile(run)]) {
    const { points } = await readActivity(file);
    const found = measure(points);
    near(found.distance_m, 5400, 12);
    near(found.climb_m, 270, 12);
    assert.deepEqual([found.day, found.moving, found.elapsed], ["2027-05-09", 1800, 1800]);
    near(found.bests.best_1k!, 334, 2);
    near(found.bests.best_5k!, 1667, 5);
    assert.equal(found.bests.best_10k, undefined);
  }
});

test("a watch that repeats its distance for some seconds did not stop", async () => {
  // Most watches count the way every second and write it down only now and then.
  const run = line({ seconds: 1800, speed: 2.6, climb: 0.02 }).map((point, at, all) => ({
    ...point,
    metres: all[at - (at % 4)]!.metres,
  }));
  const { points } = await readActivity(fitFile(run));
  const found = measure(points);
  assert.deepEqual([found.moving, found.elapsed], [1800, 1800]);
  near(found.climb_m, 94, 2);
  assert.equal(found.descent_m, 0);
});

test("a step too slow to be a run is a stop, also between two points", () => {
  const run = line({ seconds: 600, speed: 3 });
  const waits = run.map((point, at) => ({
    ...point,
    metres: Math.min(point.metres!, 900) + Math.max(0, at - 400) * 3,
  }));
  // From second 300 to second 400 nothing moves.
  near(measure(waits).moving, 500, 9);
  assert.equal(measure(waits).elapsed, 600);
});

test("the totals of the watch count, unless its points say something else", async () => {
  const run = line({ seconds: 1000, speed: 3, climb: 0.03 });
  const own = { seconds: 1003.4, metres: 3010, climb: 96, descent: 4 };
  const read = async (...totals: (typeof own)[]) => {
    const activity = await readActivity(fitFile(run, { totals }));
    const { elapsed, distance_m, climb_m, descent_m } = measure(activity.points, activity.totals);
    return [elapsed, distance_m, climb_m, descent_m];
  };
  const points = await read();
  assert.deepEqual(points.slice(0, 2), [1000, 3000]);
  assert.deepEqual(await read(own), [1003, 3010, 96, 4]);
  assert.deepEqual(await read({ ...own, seconds: 5000, metres: 9000 }), [1000, 3000, 96, 4]);
  assert.deepEqual(await read({ ...own, climb: 1600, descent: 1600 }), [
    1003,
    3010,
    ...points.slice(2),
  ]);
  // 0xffff is how a watch says that it does not know.
  assert.deepEqual(await read({ ...own, climb: 0xffff }), [1003, 3010, points[2], 4]);
  // Two sports in one file have no total of the run.
  assert.deepEqual(await read(own, own), points);
});

test("each whole kilometre has its seconds", () => {
  const run = line({ seconds: 1200, speed: 4 }).filter((_, at) => at % 7 === 0);
  assert.deepEqual(measure(run).splits, [250, 250, 250, 250]);
  assert.deepEqual(measure(line({ seconds: 100, speed: 3 })).splits, []);
});

test("a packed file is read, and a broken or huge one is refused", async () => {
  const run = gpxFile(line({ seconds: 60, speed: 3 }));
  const packed = gzipSync(new Uint8Array(await run.arrayBuffer()));
  assert.equal((await readActivity(new Blob([packed]))).points.length, 61);
  const cut = new Blob([packed.subarray(0, 40)]);
  await assert.rejects(readActivity(cut), /não pôde ser lido/);
  const bomb = new Blob([gzipSync(new Uint8Array(41_000_000))]);
  await assert.rejects(readActivity(bomb), /demasiado grande/);
  const huge = { size: 41_000_000 } as Blob;
  await assert.rejects(readActivity(huge), /demasiado grande/);
});

test("a ride, a file without times, and entities are refused", async () => {
  const run = line({ seconds: 60, speed: 3 });
  await assert.rejects(readActivity(tcxFile(run, "Biking")), /não é de uma corrida/);
  await assert.rejects(readActivity(fitFile(run, { sport: 2 })), /não é de uma corrida/);
  await assert.rejects(readActivity(gpxFile(run, "cycling")), /não é de uma corrida/);
  assert.equal((await readActivity(gpxFile(run, "9"))).points.length, 61);
  assert.equal((await readActivity(gpxFile(run, "trail_running"))).points.length, 61);
  await assert.rejects(readActivity(new Blob(["<gpx></gpx>"])), /pontos com hora/);
  const entity = '<!DOCTYPE gpx [<!ENTITY a "b">]><gpx/>';
  await assert.rejects(readActivity(new Blob([entity])), /não pôde ser lido/);
});

test("a FIT file of any watch is read", async () => {
  const run = line({ seconds: 100, speed: 3, climb: 0.1 });
  for (const options of [
    { big: true },
    { short: true },
    { extra: true },
    { oldHeight: true },
    { sport: null },
  ]) {
    const { points } = await readActivity(fitFile(run, options));
    assert.equal(points.length, 101, JSON.stringify(options));
    near(points[100]!.time, run[100]!.time, 0);
    near(points[100]!.latitude!, run[100]!.latitude!, 0.00001);
    near(points[100]!.altitude!, run[100]!.altitude!, 0.3);
  }
});

test("half a FIT file is still good, and one without a start is not", async () => {
  const whole = fitFile(line({ seconds: 100, speed: 3 }));
  const half = await readActivity(whole.slice(0, 1000));
  assert.ok(half.points.length > 20 && half.points.length < 100);
  const bytes = new Uint8Array(await whole.slice(0, 40).arrayBuffer());
  bytes[14] = 0x05;
  await assert.rejects(readActivity(new Blob([bytes])), /não pôde ser lido/);
});

test("indoors there is a distance and no place", async () => {
  const run = line({ seconds: 600, speed: 3 }).map((point) => ({
    ...point,
    latitude: null,
    longitude: null,
    altitude: null,
  }));
  for (const file of [fitFile(run), tcxFile(run)]) {
    const { points } = await readActivity(file);
    const found = measure(points);
    assert.deepEqual([found.distance_m, found.climb_m], [1800, 0]);
    assert.deepEqual(courseOf(points), []);
  }
});

test("a stop counts in a race and not in a training, and a jump of the GPS counts nowhere", () => {
  const run = line({ seconds: 600, speed: 3 }).map((point) => ({ ...point, metres: null }));
  const stopped: Point[] = run.map((point, at) =>
    at > 300 ? { ...point, time: point.time + 120 } : point,
  );
  const rest = measure(stopped);
  assert.equal(rest.elapsed, 720);
  near(rest.moving, 600, 2);
  const jumped = run.map((point, at) =>
    at === 300 ? { ...point, latitude: point.latitude! + 0.01 } : point,
  );
  near(measure(jumped).distance_m, 1800, 10);
  const twice = run.flatMap((point) => [point, point]);
  assert.equal(measure(twice).distance_m, measure(run).distance_m);
});

test("noise of the sensor is no climb, and hills are", () => {
  const noise = (at: number) => (at % 2 ? 1.5 : -1.5);
  const flat = line({ seconds: 3600, speed: 3 }).map((point, at) => ({
    ...point,
    altitude: 100 + noise(at),
  }));
  assert.equal(measure(flat).climb_m, 0);
  const hills = flat.map((point, at) => ({
    ...point,
    // Three hills of 100 metres.
    altitude: 100 + 50 * (1 - Math.cos((at / 1200) * 2 * Math.PI)) + noise(at),
  }));
  near(measure(hills).climb_m, 300, 12);
  near(measure(hills).descent_m, 300, 12);
  const gap = hills.map((point, at) => (at % 3 ? { ...point, altitude: null } : point));
  near(measure(gap).climb_m, 300, 12);
});

test("the best kilometre is the fast one in the middle", () => {
  const slow = line({ seconds: 400, speed: 2.5 });
  const metres = (at: number) => (at < 400 ? at * 2.5 : 1000 + (at - 400) * 4);
  const mixed: Point[] = Array.from({ length: 1000 }, (_, at) => ({
    ...slow[0]!,
    time: slow[0]!.time + at,
    metres: at < 700 ? metres(at) : 2200 + (at - 700) * 2.5,
  }));
  assert.equal(measure(mixed).bests.best_1k, 250);
});

test("the course has at most 300 places and keeps its shape", () => {
  const points: Point[] = Array.from({ length: 12_000 }, (_, at) => ({
    time: at,
    // A circle of about 11 kilometres with a wobble.
    latitude: 38.8 + 0.015 * Math.sin(at / 1910) + 0.0001 * Math.sin(at / 7),
    longitude: -9.4 + 0.02 * Math.cos(at / 1910),
    altitude: null,
    metres: null,
  }));
  const course = courseOf(points);
  assert.ok(course.length > 20 && course.length <= 300, String(course.length));
  const last = points[points.length - 1]!;
  near(between(course[0]!, [38.8, -9.38]), 0, 2);
  near(between(course[course.length - 1]!, [last.latitude!, last.longitude!]), 0, 2);
  assert.ok(course.flat().every((value) => String(value).replace(/.*\./, "").length <= 5));
  assert.equal(courseOf(points.slice(0, 2)).length, 2);
});
