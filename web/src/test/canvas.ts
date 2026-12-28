/** A canvas for jsdom, which has none. It writes down what the code draws and asks for. */

import { concat, utf8, type Bytes } from "../crypto/bytes.ts";

interface Behaviour {
  width?: number;
  height?: number;
  /** The size of the WebP file for a quality. */
  sizeOf?: (quality: number) => number;
  /** The file of a browser that writes no WebP. */
  jpeg?: Bytes | null;
  /** The browser cannot read the picture. */
  broken?: boolean;
}

/** Build a WebP file from chunks. A chunk with an odd size gets one more byte. */
export function webp(...chunks: [string, number[]][]): Bytes {
  const body = concat(
    ...chunks.map(([name, content]) =>
      concat(
        utf8(name),
        new Uint8Array([content.length % 256, content.length >> 8, content.length >> 16, 0]),
        new Uint8Array(content),
        new Uint8Array(content.length % 2),
      ),
    ),
  );
  const file = concat(utf8("RIFF0000WEBP"), body);
  new DataView(file.buffer).setUint32(4, file.length - 8, true);
  return file;
}

/** What the canvas writes, unless a test asks for something else. */
export const PICTURE = webp(["VP8 ", [1, 2]]);

/** Install the canvas. Call `restore` after the test. */
export function fakeCanvas({
  width = 100,
  height = 100,
  sizeOf,
  jpeg,
  broken = false,
}: Behaviour = {}) {
  const drawn: number[][] = [];
  const asked: [string, number][] = [];
  const make = document.createElement.bind(document);
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      fillRect: () => undefined,
      drawImage: (_picture: unknown, ...numbers: number[]) => drawn.push(numbers),
    }),
    toBlob: (done: (blob: Blob | null) => void, type: string, quality: number) => {
      asked.push([type, quality]);
      // The names and the sizes in front of the picture take 20 bytes.
      const file = sizeOf ? webp(["VP8 ", new Array(sizeOf(quality) - 20).fill(0)]) : PICTURE;
      if (jpeg === undefined) {
        done(new Blob([file], { type }));
      } else if (type === "image/webp") {
        // The standard asks a browser to write PNG instead of a type that it does not know.
        done(new Blob([file], { type: "image/png" }));
      } else {
        done(jpeg && new Blob([jpeg], { type }));
      }
    },
  };
  document.createElement = ((name: string) =>
    name === "canvas" ? canvas : make(name)) as typeof document.createElement;
  globalThis.createImageBitmap = (async () => {
    if (broken) {
      throw new Error("not a picture");
    }
    return { width, height, close: () => undefined };
  }) as unknown as typeof createImageBitmap;
  return {
    drawn,
    asked,
    restore: () => {
      document.createElement = make;
    },
  };
}
