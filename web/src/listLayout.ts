/**
 * Read a result list whose columns have no known titles. Only a masked form of the columns leaves the
 * browser: every letter becomes A or a, and every digit 9. The API masks its own lists the same way.
 */

import type { Schemas } from "./api/client.ts";
import { parseTime } from "./format.ts";
import {
  isSound,
  isTitle,
  linesByRoles,
  linesByTitle,
  readLines,
  type Line,
} from "./resultList.ts";
import type { Table } from "./tables.ts";

export type MaskedColumn = Schemas["MaskedColumn"];
type Roles = Schemas["ColumnRoles"];

const MAX_COLUMNS = 24;
const SHAPES = 6;
const CODES = 12;
const WIDTH = 40;
const HEAD_ROWS = 30;
const MOST = 0.8;
// Sexes, age groups, and those who did not finish.
const KNOWN_CODES = new Set("M F H D SEN JUN JUV VET DNF DNS DSQ DQ".split(" "));
// A bib such as F12 and a club such as ACB21 look like an age group and are not one.
const AGE_GROUP =
  /^(?:[MFHDUV]|VM|VF|SM|SF|MV|FV|VET[MF]?|SEN|MAST|SUB)(?:1[4-9]|2[0-3]|[2-9][05])$/;

function hidden(letter: string): string {
  if (/\p{L}/u.test(letter)) {
    return /\p{Lu}/u.test(letter) ? "A" : "a";
  }
  return /\p{N}/u.test(letter) ? "9" : letter;
}

/** Hide a text and keep its form. */
function shape(text: string): string {
  const plain = text.trim().replaceAll(/\s+/g, " ");
  return Array.from(plain, hidden).slice(0, WIDTH).join("");
}

/** Return a title. One with a long number is not a title. */
function titleOf(text: string): string {
  return /\d{4}/.test(text) ? "" : text.slice(0, WIDTH).trim();
}

/** Find the known codes that are in two rows or more. One row alone could be somebody. */
function codesOf(values: readonly string[]): string[] {
  const rows = new Map<string, number>();
  for (const word of values.flatMap((value) => [...new Set(value.trim().split(/\s+/))])) {
    rows.set(word, (rows.get(word) ?? 0) + 1);
  }
  return [...rows]
    .filter(([word, count]) => count > 1 && (KNOWN_CODES.has(word) || AGE_GROUP.test(word)))
    .map(([word]) => word)
    .sort()
    .slice(0, CODES);
}

function maskColumn(title: string, values: readonly string[]): MaskedColumn {
  const filled = values.filter((value) => value.trim());
  return {
    header: titleOf(title),
    hint: "",
    shapes: [...new Set(filled.map(shape))].slice(0, SHAPES),
    codes: codesOf(filled),
  };
}

/** Tell whether a row holds titles. A row with a time or a plain number is a runner. */
function isHead(row: readonly string[]): boolean {
  return (
    row.length > 1 &&
    row.some(isTitle) &&
    !row.some((cell) => parseTime(cell) !== null || /^\d+$/.test(cell.trim()))
  );
}

interface Parts {
  /** Empty when the list has no known titles. */
  head: string[];
  rows: Table;
  /** Most rows have columns. Lines of a PDF often have none. */
  hasColumns: boolean;
}

/** Split a table in its titles and its rows. */
function split(table: Table): Parts {
  const at = table.slice(0, HEAD_ROWS).findIndex(isHead);
  const body = table.slice(at + 1);
  const rows = body.filter((row) => row.length > 1);
  const hasColumns = rows.length > 0 && rows.length >= MOST * body.length;
  return { head: table[at] ?? [], rows, hasColumns };
}

/** Describe the columns of a list without its content. */
function maskedColumns({ head, rows }: Parts): MaskedColumn[] {
  const width = Math.min(MAX_COLUMNS, Math.max(0, ...rows.map((row) => row.length)));
  return Array.from({ length: width }, (_, at) =>
    maskColumn(
      head[at] ?? "",
      rows.map((row) => row[at] ?? ""),
    ),
  );
}

/** Ask which column holds what. The answer is nothing when nobody can tell. */
export type AskLayout = (columns: MaskedColumn[]) => Promise<Roles | null>;

/** Read a list by its titles, then with the answer to its masked columns, and then as plain text. */
export async function readList(table: Table, ask: AskLayout): Promise<Line[]> {
  const parts = split(table);
  const { rows, hasColumns } = parts;
  const known = linesByTitle(table);
  if (!hasColumns || (known && isSound(rows.length, known))) {
    return readLines(table);
  }
  const roles = await ask(maskedColumns(parts));
  const lines = roles ? linesByRoles(rows, roles) : [];
  return isSound(rows.length, lines) ? lines : readLines(table);
}

const EACH_MS = 2_000;
const MOST_TIMES = 20;
const pause = (ms: number) => new Promise<void>((resolve) => void setTimeout(resolve, ms));

/**
 * Ask until there is an answer. The server cannot ask a model by itself, so its worker does it, and
 * the same question reads what the worker stored. `sleep` is for tests.
 */
export async function waitFor(
  question: () => Promise<Schemas["LayoutState"]>,
  sleep = pause,
): Promise<Roles | null> {
  for (let times = 0; times < MOST_TIMES; times += 1) {
    const { state, columns } = await question();
    if (state !== "waiting") {
      return columns;
    }
    await sleep(EACH_MS);
  }
  return null;
}
