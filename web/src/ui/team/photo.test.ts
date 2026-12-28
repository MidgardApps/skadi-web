import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import type { Bytes } from "../../crypto/bytes.ts";
import { plainJpeg, plainWebp } from "../../picture.ts";
import { fakeCanvas, PICTURE, webp } from "../../test/canvas.ts";
import { middle, squarePhoto } from "./photo.ts";

let restore = () => undefined as void;
afterEach(() => restore());

const segment = (marker: number, ...content: number[]) => [
  0xff,
  marker,
  0,
  content.length + 2,
  ...content,
];
const SCAN = [0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9];
const jpeg = (...parts: number[][]): Bytes =>
  new Uint8Array([0xff, 0xd8, ...parts.flat(), ...SCAN]);

test("the square is in the middle of the longer side", () => {
  assert.deepEqual(middle(800, 600), { x: 100, y: 0, side: 600 });
  assert.deepEqual(middle(600, 1000), { x: 0, y: 200, side: 600 });
});

test("a JPEG keeps its picture and loses the place, the camera, and the comments", () => {
  const frame = segment(0xc0, 8, 1, 1);
  const head = segment(0xe0, 74, 70);
  const place = segment(0xe1, 69, 120);
  const profile = segment(0xef, 1);
  const comment = segment(0xfe, 104, 105);
  assert.deepEqual(plainJpeg(jpeg(head, place, profile, frame, comment)), jpeg(head, frame));
  // A file that is cut ends the walk.
  assert.deepEqual(plainJpeg(new Uint8Array([0xff, 0xd8, 0xff])), new Uint8Array([255, 216, 255]));
});

test("a WebP keeps its picture and loses the colour profile, the place, and the camera", () => {
  const picture: [string, number[]] = ["VP8 ", [1, 2, 3]];
  const full = webp(
    ["VP8X", [0x3c, 0, 0, 0]],
    ["ICCP", [1, 2, 3]],
    ["ALPH", [7]],
    picture,
    ["EXIF", [4, 4]],
    ["XMP ", [5]],
  );
  // The transparency stays, with its bit.
  assert.deepEqual(plainWebp(full), webp(["VP8X", [0x10, 0, 0, 0]], ["ALPH", [7]], picture));
  assert.deepEqual(plainWebp(webp(picture)), webp(picture));
});

test("a picture becomes a small square WebP", async () => {
  const seen = fakeCanvas({ width: 4000, height: 3000 });
  restore = seen.restore;
  assert.deepEqual(await squarePhoto(new Blob(["x"])), PICTURE);
  assert.deepEqual(seen.drawn, [[500, 0, 3000, 3000, 0, 0, 512, 512]]);
  assert.deepEqual(seen.asked, [["image/webp", 0.85]]);
  // A small picture does not grow.
  const small = fakeCanvas({ width: 90, height: 100 });
  await squarePhoto(new Blob(["x"]));
  assert.deepEqual(small.drawn, [[0, 5, 90, 90, 0, 0, 90, 90]]);
});

test("the quality falls until the file is small enough", async () => {
  const seen = fakeCanvas({
    sizeOf: (quality) => (quality > 0.6 ? 100_002 : 100_000),
  });
  restore = seen.restore;
  assert.equal((await squarePhoto(new Blob(["x"]))).length, 100_000);
  assert.deepEqual(
    seen.asked.map(([, quality]) => quality),
    [0.85, 0.7, 0.5],
  );
  restore();
  restore = fakeCanvas({ sizeOf: () => 200_000 }).restore;
  await assert.rejects(squarePhoto(new Blob(["x"])), /demasiado grande/);
});

test("a browser without WebP writes a JPEG without metadata", async () => {
  const file = jpeg(segment(0xe1, 1), segment(0xc0, 1));
  restore = fakeCanvas({ jpeg: file }).restore;
  assert.deepEqual(await squarePhoto(new Blob(["x"])), jpeg(segment(0xc0, 1)));
  restore();
  // Some browsers refuse to write at all.
  restore = fakeCanvas({ jpeg: null }).restore;
  await assert.rejects(squarePhoto(new Blob(["x"])), /demasiado grande/);
});

test("something that is not a picture gives a message", async () => {
  restore = fakeCanvas({ broken: true }).restore;
  await assert.rejects(squarePhoto(new Blob(["x"])), /Não foi possível ler/);
});
