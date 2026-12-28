/**
 * A reader for the elements of a track file. It gives plain values and no document, so nothing of a
 * file can reach the page as markup. It does not replace entities, because no value needs one.
 */

import { NOT_READABLE } from "./points.ts";

export interface Item {
  /** The name without its prefix. */
  readonly name: string;
  /** The rest of the tag, as written. */
  readonly rest: string;
  /** The text directly inside. */
  text: string;
  readonly children: Item[];
}

const CDATA = "<![CDATA[";
/** What is not an element, with its end. */
const OTHER = [
  ["<!--", "-->"],
  ["<?", "?>"],
  [CDATA, "]]>"],
] as const;

function find(text: string, mark: string, from: number): number {
  const at = text.indexOf(mark, from);
  if (at < 0) {
    throw new Error(NOT_READABLE);
  }
  return at;
}

/** Find the end of a tag. A quoted value may hold a ">". */
function tagEnd(text: string, from: number): number {
  const stop = /[>"']/g;
  stop.lastIndex = from;
  for (let hit = stop.exec(text); hit; hit = stop.exec(text)) {
    if (hit[0] === ">") {
      return hit.index;
    }
    stop.lastIndex = find(text, hit[0], stop.lastIndex) + 1;
  }
  throw new Error(NOT_READABLE);
}

function itemOf(tag: string): Item {
  const space = tag.search(/\s/);
  const name = space < 0 ? tag : tag.slice(0, space);
  const local = name.slice(name.lastIndexOf(":") + 1);
  return { name: local, rest: tag.slice(name.length), text: "", children: [] };
}

/** Open or close an element. `open` holds the elements around it, the outermost first. */
function apply(tag: string, open: Item[], parent: Item): void {
  if (tag.startsWith("/")) {
    if (open.length < 2 || itemOf(tag.slice(1)).name !== parent.name) {
      throw new Error(NOT_READABLE);
    }
    open.pop();
    return;
  }
  const alone = tag.endsWith("/");
  const item = itemOf(alone ? tag.slice(0, -1) : tag);
  parent.children.push(item);
  if (!alone) {
    open.push(item);
  }
}

/** Read what starts at a "<", and return where it ends. */
function step(text: string, at: number, open: Item[], parent: Item): number {
  const other = OTHER.find(([start]) => text.startsWith(start, at));
  if (other) {
    const [start, stop] = other;
    const end = find(text, stop, at + start.length);
    if (start === CDATA) {
      parent.text += text.slice(at + start.length, end);
    }
    return end + stop.length;
  }
  const end = tagEnd(text, at + 1);
  apply(text.slice(at + 1, end), open, parent);
  return end + 1;
}

/** Read a file into elements, or refuse one that ends early or does not nest. */
export function readElements(text: string): Item {
  const root = itemOf("");
  const open = [root];
  let at = 0;
  for (let next = text.indexOf("<"); next >= 0; next = text.indexOf("<", at)) {
    const parent = open.at(-1) ?? root;
    parent.text += text.slice(at, next);
    at = step(text, next, open, parent);
  }
  if (open.length > 1) {
    throw new Error(NOT_READABLE);
  }
  return root;
}

/** Find every element of a name, in the order of the file. */
export function all(root: Item, name: string): Item[] {
  const found: Item[] = [];
  const left = [root];
  for (let item = left.pop(); item; item = left.pop()) {
    if (item.name === name) {
      found.push(item);
    }
    for (const child of [...item.children].reverse()) {
      left.push(child);
    }
  }
  return found;
}

/** Read an attribute, or null when the element does not have it. */
export function attribute(item: Item, name: string): string | null {
  const quote = /["']/g;
  let from = 0;
  for (let hit = quote.exec(item.rest); hit; hit = quote.exec(item.rest)) {
    const end = find(item.rest, hit[0], quote.lastIndex);
    if (item.rest.slice(from, hit.index).replace("=", "").trim() === name) {
      return item.rest.slice(quote.lastIndex, end);
    }
    from = end + 1;
    quote.lastIndex = from;
  }
  return null;
}
