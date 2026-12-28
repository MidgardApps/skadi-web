/** Draw a picture again on the device. That makes it small, and leaves the place and the camera behind. */

import { concat, type Bytes } from "./crypto/bytes.ts";

// A lower quality for a picture that is too large at the one before.
const QUALITIES = [0.85, 0.7, 0.5, 0.3];

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

// What a WebP file can say besides the picture: a colour profile, the camera and the place, and more text.
const EXTRA_CHUNKS = new Set(["ICCP", "EXIF", "XMP "]);
// The bits of the first chunk that promise those three.
const EXTRA_BITS = 0x2c;

/** Remove the chunks of a WebP file that say more than the picture. Chrome writes a colour profile. */
export function plainWebp(raw: Bytes): Bytes {
  const numbers = new DataView(raw.buffer, raw.byteOffset, raw.length);
  const kept = [raw.slice(0, 12)];
  let at = 12;
  while (at + 8 <= raw.length) {
    const name = String.fromCharCode(...raw.slice(at, at + 4));
    const size = numbers.getUint32(at + 4, true);
    const chunk = raw.slice(at, at + 8 + size + (size % 2));
    if (name === "VP8X") {
      chunk[8]! &= ~EXTRA_BITS;
    }
    if (!EXTRA_CHUNKS.has(name)) {
      kept.push(chunk);
    }
    at += chunk.length;
  }
  const file = concat(...kept);
  new DataView(file.buffer).setUint32(4, file.length - 8, true);
  return file;
}

const isExtra = (marker: number) => (marker > 0xe0 && marker <= 0xef) || marker === 0xfe;

/** Remove the segments of a JPEG file that say more than the picture, which Safari writes. */
export function plainJpeg(raw: Bytes): Bytes {
  const kept = [raw.slice(0, 2)];
  let at = 2;
  while (at + 4 <= raw.length && raw[at + 1] !== 0xda) {
    const end = at + 2 + raw[at + 2]! * 256 + raw[at + 3]!;
    if (!isExtra(raw[at + 1]!)) {
      kept.push(raw.slice(at, end));
    }
    at = end;
  }
  return concat(...kept, raw.slice(at));
}

/** Write a canvas as WebP, or as JPEG in a browser that cannot. */
async function write(canvas: HTMLCanvasElement, quality: number): Promise<Bytes | null> {
  const webp = await encode(canvas, "image/webp", quality);
  if (webp?.type === "image/webp") {
    return plainWebp(new Uint8Array(await webp.arrayBuffer()));
  }
  const jpeg = await encode(canvas, "image/jpeg", quality);
  return jpeg ? plainJpeg(new Uint8Array(await jpeg.arrayBuffer())) : null;
}

/** Which part of a picture to draw, and how large. */
export interface Frame {
  x: number;
  y: number;
  from: readonly [number, number];
  to: readonly [number, number];
}

/** Draw a part of a picture, and return a file that is at most `most` bytes large. */
export async function redraw(
  file: Blob,
  frame: (width: number, height: number) => Frame,
  most: number,
): Promise<Bytes> {
  const picture = await createImageBitmap(file).catch(() => null);
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!picture || !pen) {
    throw new Error("Não foi possível ler esta imagem. Experimenta outra.");
  }
  const { x, y, from, to } = frame(picture.width, picture.height);
  [canvas.width, canvas.height] = to;
  // A JPEG file has no transparency, so the empty part of a logo is white and not black.
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, x, y, ...from, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of QUALITIES) {
    const raw = await write(canvas, quality);
    if (raw && raw.length <= most) {
      return raw;
    }
  }
  throw new Error("Esta imagem fica demasiado grande. Experimenta outra.");
}
