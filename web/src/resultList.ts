/** Find the athletes of the team in a result list. The list itself stays in the browser. */

import type { Schemas } from "./api/client.ts";
import { parseTime } from "./format.ts";
import { fold, likeness } from "./names.ts";
import type { Table } from "./tables.ts";

type Wanted = Schemas["Wanted"];
type Outcome = Schemas["MatchedEntry"]["outcome"];
type Roles = Schemas["ColumnRoles"];

/** One line of a result list. */
export interface Line {
  name: string;
  /** The bib number, or every number of a line without columns. */
  bibs: string[];
  outcome: NonNullable<Outcome>;
  seconds: number | null;
  overall: number | null;
  gender: number | null;
  inCategory: number | null;
  category: string;
}

type Column = "name" | "bib" | "time" | "overall" | "gender" | "inCategory" | "category";

// The first name of a list that the header has wins.
const HEADERS: Readonly<Record<Column, readonly string[]>> = {
  name: ["nome", "nome do atleta", "atleta", "participante", "name", "athlete", "runner"],
  bib: ["dorsal", "n dorsal", "no dorsal", "num dorsal", "bib", "numero", "num", "peito"],
  time: [
    "tempo chip",
    "tempo liquido",
    "tempo real",
    "chip",
    "chip time",
    "net time",
    "tempo oficial",
    "tempo final",
    "tempo prova",
    "tempo",
    "time",
    "gun time",
  ],
  overall: [
    "class geral",
    "classificacao geral",
    "pos geral",
    "geral",
    "class",
    "classificacao",
    "posicao",
    "pos",
    "lugar",
    "overall",
    "rank",
    "position",
    "place",
  ],
  gender: [
    "class sexo",
    "class genero",
    "pos sexo",
    "pos genero",
    "pos gen",
    "pos m f",
    "gender rank",
    "gender position",
  ],
  inCategory: [
    "class escalao",
    "pos escalao",
    "class esc",
    "pos esc",
    "pos cat",
    "category rank",
    "category position",
  ],
  category: ["escalao", "esc", "categoria", "cat", "category", "age group"],
};

const TITLES = new Set(Object.values(HEADERS).flat());

/** Tell whether a cell is one of the known titles. */
export function isTitle(text: string): boolean {
  return TITLES.has(fold(text));
}

/** The places of the columns. A name can have two, and a time a second choice. */
type Columns = Partial<Record<Column, readonly number[]>> & { hoursFirst?: boolean };

function columnsOf(row: readonly string[]): Columns {
  const cells = row.map(fold);
  const found = Object.entries(HEADERS).map(([column, names]) => {
    const name = names.find((item) => cells.includes(item));
    return [column, name ? [cells.indexOf(name)] : []] as const;
  });
  return Object.fromEntries(found.filter(([, places]) => places.length > 0));
}

/** Write the answer about a list without known titles as columns. */
function columnsFrom(roles: Roles): Columns {
  const places = (...given: (number | null | undefined)[]) =>
    given.filter((at) => at !== null && at !== undefined);
  return {
    name: roles.name,
    time: places(roles.chip_time, roles.time),
    bib: places(roles.bib),
    overall: places(roles.rank),
    gender: places(roles.gender_rank),
    inCategory: places(roles.category_rank),
    category: places(roles.category),
    hoursFirst: roles.two_part_time === "hours_minutes",
  };
}

const OUTCOMES: readonly [RegExp, NonNullable<Outcome>][] = [
  [/\b(dns|nao partiu|nao compareceu|faltou)\b/, "dns"],
  [/\b(dnf|dnc|abandonou|abandono|desistiu|desistencia|retirado|desclassificado|dsq|dq)\b/, "dnf"],
];

function outcomeOf(text: string): NonNullable<Outcome> {
  return OUTCOMES.find(([pattern]) => pattern.test(fold(text)))?.[1] ?? "finished";
}

function rank(text: string | undefined): number | null {
  const number = Number(/^\s*(\d{1,6})\s*(?:[.ºª°/]|$)/.exec(text ?? "")?.[1] ?? 0);
  return number || null;
}

/** Read a time. Some lists write 3:45 for hours and minutes. */
function timeOf(text: string, hoursFirst = false): number | null {
  const short = hoursFirst ? /^\s*(\d{1,2})[:h]([0-5]\d)\s*$/.exec(text) : null;
  return short ? Number(short[1]) * 3600 + Number(short[2]) * 60 || null : parseTime(text);
}

/** Split a place in the age group with its name, such as "3-M40". */
function categoryOf(text: string): { place: number | null; category: string } {
  const both = /^(\d{1,5})\s*[-–]\s*(\D.*)$/.exec(text);
  return both ? { place: rank(both[1]), category: both[2] ?? "" } : { place: null, category: text };
}

function fromColumns(row: readonly string[], columns: Columns): Line {
  const cells = (column: Column) => (columns[column] ?? []).map((at) => row[at] ?? "");
  const cell = (column: Column) => cells(column).join(" ").trim();
  const times = cells("time").map((text) => timeOf(text, columns.hoursFirst));
  const seconds = times.find((time) => time !== null) ?? null;
  const { place, category } = categoryOf(cell("category"));
  return {
    name: cell("name"),
    bibs: [cell("bib")].filter(Boolean),
    outcome: seconds ? "finished" : outcomeOf(row.join(" ")),
    seconds,
    overall: rank(cell("overall")),
    gender: rank(cell("gender")),
    inCategory: rank(cell("inCategory")) ?? place,
    category,
  };
}

const TIME = /\b\d{1,3}[:h]\d{2}(?:[:m']\d{2})?(?:[.,]\d+)?\b/g;

/** Read a line without columns: the first number is the rank, and the first time is the result. */
function fromText(row: readonly string[]): Line {
  const text = row.join(" ");
  const seconds = (text.match(TIME) ?? []).map(parseTime).find((time) => time !== null) ?? null;
  const bare = text.replaceAll(TIME, " ");
  const numbers = bare.match(/\b\d{1,6}\b/g) ?? [];
  return {
    name: bare.replaceAll(/\S*\d\S*/g, " "),
    bibs: numbers,
    outcome: seconds ? "finished" : outcomeOf(text),
    seconds,
    overall: rank(numbers[0]),
    gender: null,
    inCategory: null,
    category: "",
  };
}

/** Keep the lines that name somebody with a time, or with a reason to have none. */
function useful(lines: readonly Line[]): Line[] {
  return lines.filter(
    (line) => line.name.trim() && (line.seconds !== null || line.outcome !== "finished"),
  );
}

/** Read a list by its titles, or nothing when it has none that name the athletes. */
export function linesByTitle(table: Table): Line[] | null {
  const head = table
    .slice(0, 30)
    .findIndex((row) => columnsOf(row).name !== undefined && row.length > 1);
  if (head < 0) {
    return null;
  }
  const columns = columnsOf(table[head]!);
  return useful(table.slice(head + 1).map((row) => fromColumns(row, columns)));
}

/** Read rows whose columns somebody else has told apart. */
export function linesByRoles(rows: Table, roles: Roles): Line[] {
  const columns = columnsFrom(roles);
  return useful(rows.map((row) => fromColumns(row, columns)));
}

/** Read a result list, with or without a header. */
export function readLines(table: Table): Line[] {
  return linesByTitle(table) ?? useful(table.map(fromText));
}

// A list by gun time that shows chip times is out of order by the width of the start.
const SLACK_SECONDS = 180;

function inOrder(lines: readonly Line[]): boolean {
  const placed = lines
    .flatMap(({ overall, seconds }) => (overall && seconds ? [{ overall, seconds }] : []))
    .sort((a, b) => a.overall - b.overall || a.seconds - b.seconds);
  const late = placed.filter(
    (line, at) => at > 0 && line.seconds < placed[at - 1]!.seconds - SLACK_SECONDS,
  );
  return late.length <= 0.05 * Math.max(0, placed.length - 1);
}

/** Tell whether the columns were understood: most rows can be read, in the order of time. */
export function isSound(rows: number, lines: readonly Line[]): boolean {
  return (
    lines.length > 0 &&
    lines.length >= 0.8 * rows &&
    lines.every((line) => /\p{L}/u.test(line.name)) &&
    inOrder(lines)
  );
}

/** An athlete with a line of the list. */
export interface Match {
  wanted: Wanted;
  line: Line;
  /** The bib or the whole name says so. Otherwise somebody has to look. */
  certain: boolean;
}

const POSSIBLE = 0.75;

function score(wanted: Wanted, line: Line): number {
  const names = [...wanted.names, wanted.alias];
  const name = Math.max(...names.map((item) => likeness(item, line.name)));
  const bib = Boolean(wanted.bib) && line.bibs.includes(wanted.bib ?? "");
  // Somebody else can run with the number, so a bib needs a name that fits a little.
  return bib && name >= 0.4 ? 2 : name;
}

/** Return the best line for each athlete who has one. */
export function matchLines(lines: readonly Line[], wanted: readonly Wanted[]): Match[] {
  const found = wanted.flatMap((athlete) => {
    const scores = lines.map((line) => score(athlete, line));
    const best = Math.max(0, ...scores);
    const line = lines[scores.indexOf(best)];
    // Two people with the same name leave a doubt.
    const alone = scores.filter((item) => item === best).length === 1;
    return line && best >= POSSIBLE ? [{ wanted: athlete, line, certain: best >= 1 && alone }] : [];
  });
  // One line for two athletes is a doubt for both of them.
  return found.map((match) => ({
    ...match,
    certain: match.certain && found.filter((other) => other.line === match.line).length === 1,
  }));
}

/** Count who finished. Only this number leaves the browser, not the names. */
export function finishersOf(lines: readonly Line[]): number | null {
  return lines.filter((line) => line.seconds !== null).length || null;
}
