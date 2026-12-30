/** Fictional activity files. */

import type { Point } from "../league/points.ts";

const START = Date.parse("2027-05-09T08:30:00Z") / 1000;
const DEGREE = 111_195;

/** Build a run to the north with a point every second. */
export function line({
  seconds,
  speed,
  climb = 0,
}: {
  seconds: number;
  speed: number;
  climb?: number;
}): Point[] {
  return Array.from({ length: seconds + 1 }, (_, at) => ({
    time: START + at,
    latitude: 38.8 + (at * speed) / DEGREE,
    longitude: -9.4,
    altitude: 100 + at * speed * climb,
    metres: at * speed,
  }));
}

const iso = (time: number) => new Date(time * 1000).toISOString();

export function gpxFile(points: readonly Point[], type = ""): Blob {
  const rows = points.map(
    ({ time, latitude, longitude, altitude }) =>
      `<trkpt lat="${latitude}" lon="${longitude}"><ele>${altitude}</ele><time>${iso(time)}</time>` +
      "<extensions><gpxtpx:hr>151</gpxtpx:hr></extensions></trkpt>",
  );
  return new Blob([
    '<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="x">',
    `<trk>${type ? `<type>${type}</type>` : ""}<trkseg>${rows.join("")}`,
    "<trkpt lat='1' lon='1'></trkpt></trkseg></trk></gpx>",
  ]);
}

export function tcxFile(points: readonly Point[], sport = "Running"): Blob {
  const rows = points.map(({ time, latitude, longitude, altitude, metres }) => {
    const place =
      latitude === null
        ? ""
        : `<Position><LatitudeDegrees>${latitude}</LatitudeDegrees><LongitudeDegrees>${longitude}</LongitudeDegrees></Position>`;
    const height = altitude === null ? "" : `<AltitudeMeters>${altitude}</AltitudeMeters>`;
    return `<Trackpoint><Time>${iso(time)}</Time>${place}${height}<DistanceMeters>${metres}</DistanceMeters></Trackpoint>`;
  });
  return new Blob([
    `<TrainingCenterDatabase><Activities><Activity Sport="${sport}"><Lap><Track>`,
    rows.join(""),
    "</Track></Lap></Activity></Activities></TrainingCenterDatabase>",
  ]);
}

interface FitOptions {
  sport?: number | null;
  /** Numbers with the big end first. */
  big?: boolean;
  /** The time in the head of each message, as some watches write it. */
  short?: boolean;
  /** Fields of an app of the watch. */
  extra?: boolean;
  /** The height in two bytes. */
  oldHeight?: boolean;
  /** What the watch added up, once for each sport of the file. */
  totals?: readonly { seconds: number; metres: number; climb: number; descent: number }[];
}

const USUAL: Required<FitOptions> = {
  sport: 1,
  big: false,
  short: false,
  extra: false,
  oldHeight: false,
  totals: [],
};

/** Write a FIT file with a definition, one message for each point, and the session. */
export function fitFile(points: readonly Point[], options: FitOptions = {}): Blob {
  const { sport, big, short, extra, oldHeight, totals } = { ...USUAL, ...options };
  const bytes: number[] = [];
  const put = (value: number, size: number) => {
    const part = Array.from({ length: size }, (_, at) => Math.floor(value / 256 ** at) % 256);
    bytes.push(...(big ? part.reverse() : part));
  };
  const place = (degrees: number | null) => {
    const value = degrees === null ? 0x7fffffff : Math.round((degrees * 2 ** 31) / 180);
    put(value < 0 ? value + 2 ** 32 : value, 4);
  };
  const define = (local: number, message: number, fields: [number, number][], more = false) => {
    bytes.push(0x40 | local | (more ? 0x20 : 0), 0, big ? 1 : 0);
    put(message, 2);
    bytes.push(fields.length, ...fields.flatMap(([number, size]) => [number, size, 0]));
    if (more) {
      bytes.push(1, 0, 2, 0);
    }
  };
  const height: [number, number] = oldHeight ? [2, 2] : [78, 4];
  const base: [number, number][] = [[0, 4], [1, 4], height, [5, 4], [3, 1]];
  const timed: [number, number][] = [...base, [253, 4]];
  define(0, 20, timed, extra);
  define(1, 20, base, extra);
  points.forEach((point, at) => {
    const seconds = point.time - 631_065_600;
    const head = short && at > 0;
    bytes.push(head ? 0x80 | (1 << 5) | (seconds & 0x1f) : 0);
    place(point.latitude);
    place(point.longitude);
    const missing = oldHeight ? 0xffff : 0xffffffff;
    put(point.altitude === null ? missing : Math.round((point.altitude + 500) * 5), height[1]);
    put(Math.round((point.metres ?? 0) * 100), 4);
    bytes.push(151);
    if (!head) {
      put(seconds, 4);
    }
    if (extra) {
      put(7, 2);
    }
  });
  if (sport !== null) {
    define(2, 18, [
      [5, 1],
      [200, 3],
    ]);
    bytes.push(2, sport, 0, 0, 0);
  }
  for (const total of totals) {
    define(3, 18, [
      [7, 4],
      [9, 4],
      [22, 2],
      [23, 2],
    ]);
    bytes.push(3);
    put(total.seconds * 1000, 4);
    put(total.metres * 100, 4);
    put(total.climb, 2);
    put(total.descent, 2);
  }
  const head = new DataView(new ArrayBuffer(14));
  head.setUint8(0, 14);
  head.setUint32(4, bytes.length, true);
  head.setUint32(8, 0x2e464954, false);
  return new Blob([head, new Uint8Array(bytes), new Uint8Array(2)]);
}
