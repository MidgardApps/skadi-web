/**
 * Read the points of a FIT file, the format of Garmin, Suunto, Coros, and Polar watches. It reads the
 * place, the height, the distance, the time, the sport, and the totals of the run. The heart rate and all
 * other fields are skipped and never leave this function.
 */

import { MOST_POINTS, NOT_READABLE, type Activity, type Point, type Totals } from "./points.ts";

/** FIT counts seconds from the last day of 1989. */
const EPOCH = 631_065_600;
const SEMICIRCLES = 180 / 2 ** 31;
const RECORD = 20;
const SESSION = 18;
/** Any sport, a run, a walk, and a hike. */
const ON_FOOT = new Set([0, 1, 11, 17]);

interface Field {
  number: number;
  at: number;
  size: number;
}

/** What the next messages of one kind look like. */
interface Shape {
  message: number;
  little: boolean;
  fields: Field[];
  size: number;
}

/** How to read a whole number of each size, and the value of each that means "not known". */
const WHOLE: Record<string, [(view: DataView, at: number, little: boolean) => number, number]> = {
  1: [(view, at) => view.getUint8(at), 0xff],
  2: [(view, at, little) => view.getUint16(at, little), 0xffff],
  4: [(view, at, little) => view.getUint32(at, little), 0xffffffff],
  "-4": [(view, at, little) => view.getInt32(at, little), 0x7fffffff],
};

/** Read a whole number, or nothing when the watch did not know it. */
function whole(view: DataView, at: number, size: number, little: boolean): number | null {
  const kind = WHOLE[size];
  const value = kind?.[0](view, at, little);
  return value === undefined || value === kind?.[1] ? null : value;
}

function readShape(view: DataView, at: number, extra: boolean): { shape: Shape; end: number } {
  const little = view.getUint8(at + 1) === 0;
  const count = view.getUint8(at + 4);
  const fields: Field[] = [];
  let size = 0;
  for (let index = 0; index < count; index += 1) {
    const from = at + 5 + index * 3;
    const length = view.getUint8(from + 1);
    fields.push({ number: view.getUint8(from), at: size, size: length });
    size += length;
  }
  let end = at + 5 + count * 3;
  if (extra) {
    const more = view.getUint8(end);
    for (let index = 0; index < more; index += 1) {
      size += view.getUint8(end + 2 + index * 3);
    }
    end += 1 + more * 3;
  }
  return { shape: { message: view.getUint16(at + 2, little), little, fields, size }, end };
}

/** Return a function that reads the fields of one message by their numbers. */
function fieldsOf(view: DataView, at: number, shape: Shape) {
  return (number: number, signed = false) => {
    const field = shape.fields.find((item) => item.number === number);
    return field
      ? whole(view, at + field.at, signed ? -field.size : field.size, shape.little)
      : null;
  };
}

function readPoint(view: DataView, at: number, shape: Shape, last: number): Point {
  const read = fieldsOf(view, at, shape);
  const degrees = (value: number | null) => (value === null ? null : value * SEMICIRCLES);
  const height = read(78) ?? read(2);
  const metres = read(5);
  return {
    time: read(253) ?? last,
    latitude: degrees(read(0, true)),
    longitude: degrees(read(1, true)),
    altitude: height === null ? null : height / 5 - 500,
    metres: metres === null ? null : metres / 100,
  };
}

/** Read what the watch added up. It counts milliseconds and centimetres. */
function readTotals(read: ReturnType<typeof fieldsOf>): Totals {
  const [time, metres] = [read(7), read(9)];
  return {
    seconds: time === null ? null : time / 1000,
    metres: metres === null ? null : metres / 100,
    climb: read(22),
    descent: read(23),
  };
}

class Reader {
  readonly points: Point[] = [];
  /** One for each session. A file of several sports has more than one. */
  readonly totals: Totals[] = [];
  sport: number | null = null;
  private readonly shapes = new Map<number, Shape>();
  private last = 0;

  constructor(private readonly view: DataView) {}

  /** Read one message, and return where the next one starts. */
  step(at: number): number {
    const head = this.view.getUint8(at);
    if ((head & 0xc0) === 0x40) {
      const { shape, end } = readShape(this.view, at + 1, (head & 0x20) > 0);
      this.shapes.set(head & 0x0f, shape);
      return end;
    }
    const short = (head & 0x80) > 0;
    const shape = this.shapes.get(short ? (head >> 5) & 0x03 : head & 0x0f);
    if (!shape) {
      throw new Error(NOT_READABLE);
    }
    if (short) {
      // The five low bits of the time. A smaller value than before means the next round of 32.
      const step = ((head & 0x1f) - (this.last & 0x1f) + 32) % 32;
      this.last += step;
    }
    this.keep(at + 1, shape);
    return at + 1 + shape.size;
  }

  private keep(at: number, shape: Shape): void {
    if (shape.message === RECORD && this.points.length < MOST_POINTS) {
      const point = readPoint(this.view, at, shape, this.last);
      this.last = point.time;
      this.points.push({ ...point, time: point.time + EPOCH });
    } else if (shape.message === SESSION) {
      const read = fieldsOf(this.view, at, shape);
      this.sport ??= read(5);
      const totals = readTotals(read);
      if (Object.values(totals).some((value) => value !== null)) {
        this.totals.push(totals);
      }
    }
  }
}

/** Tell whether these bytes are a FIT file. */
export function isFit(data: ArrayBuffer): boolean {
  return data.byteLength > 14 && new DataView(data).getUint32(8, false) === 0x2e464954;
}

/** Read the points of a FIT file. */
export function readFit(data: ArrayBuffer): Activity {
  const view = new DataView(data);
  let at = view.getUint8(0);
  const end = Math.min(data.byteLength, at + view.getUint32(4, true));
  const reader = new Reader(view);
  try {
    while (at < end) {
      at = reader.step(at);
    }
  } catch {
    // A watch that lost its battery leaves half a file. What came before is still good.
    if (reader.points.length === 0) {
      throw new Error(NOT_READABLE);
    }
  }
  const [totals = null, second] = reader.totals;
  return {
    points: reader.points,
    totals: second ? null : totals,
    onFoot: ON_FOOT.has(reader.sport ?? 1),
  };
}
