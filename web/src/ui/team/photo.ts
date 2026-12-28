/** Make a small square photo on the device. */

import type { Bytes } from "../../crypto/bytes.ts";
import { redraw } from "../../picture.ts";

const SIDE = 512;
const MOST = 100_000;

/** Return the largest square in the middle of a picture. */
export function middle(width: number, height: number) {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

/** Cut a picture to a square, make it small, and return the file for the server. */
export function squarePhoto(file: Blob): Promise<Bytes> {
  const frame = (width: number, height: number) => {
    const { x, y, side } = middle(width, height);
    const small = Math.min(side, SIDE);
    return { x, y, from: [side, side], to: [small, small] } as const;
  };
  return redraw(file, frame, MOST);
}
