/** Read an activity file on this device. Nothing here sends anything. */

import { isFit, readFit } from "./fit.ts";
import { NOT_READABLE, type Activity } from "./points.ts";
import { readXml } from "./xml.ts";

/** A run of a whole day has about 20 megabytes as GPX. */
const MOST_BYTES = 40_000_000;

const TOO_BIG = "O ficheiro é demasiado grande para uma corrida.";

/** Unpack a file, and stop as soon as it is too big. */
async function unpack(file: Blob): Promise<ArrayBuffer> {
  const reader = file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return new Blob(parts).arrayBuffer();
    }
    size += value.byteLength;
    if (size > MOST_BYTES) {
      await reader.cancel();
      throw new Error(TOO_BIG);
    }
    parts.push(value);
  }
}

async function bytesOf(file: Blob): Promise<ArrayBuffer> {
  if (file.size > MOST_BYTES) {
    throw new Error(TOO_BIG);
  }
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  // Strava packs the files of its full export.
  if (head[0] !== 0x1f || head[1] !== 0x8b) {
    return file.arrayBuffer();
  }
  return unpack(file).catch((error: unknown) => {
    throw error instanceof Error && error.message === TOO_BIG ? error : new Error(NOT_READABLE);
  });
}

/** Read a GPX, FIT, or TCX file, also one that is packed with gzip. */
export async function readActivity(file: Blob): Promise<Activity> {
  const data = await bytesOf(file);
  const activity = isFit(data) ? readFit(data) : readXml(new TextDecoder().decode(data));
  if (!activity.onFoot) {
    throw new Error("Este ficheiro não é de uma corrida.");
  }
  if (activity.points.length < 2) {
    throw new Error("O ficheiro não tem pontos com hora.");
  }
  return activity;
}
