import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { Schemas } from "./api/client.ts";
import { parseTime } from "./format.ts";
import { readList, waitFor, type AskLayout, type MaskedColumn } from "./listLayout.ts";
import { likeness } from "./names.ts";
import { isSound, matchLines, type Line } from "./resultList.ts";

interface Cases {
  likeness: [string, string, number][];
  times: [string, number | null][];
  shapes: [string, string][];
  codes: { cells: string[]; codes: string[] }[];
  certain: {
    names: string[];
    bib: string;
    lines: [string, string][];
    line: number | null;
    certain: boolean;
  }[];
}

/** The API reads lists with the same rules, and has the same cases. */
const CASES = JSON.parse(
  readFileSync(new URL("../contract/list-cases.json", import.meta.url), "utf8"),
) as Cases;

/** Answer with these columns, and keep what was asked. */
function model(roles: Partial<Schemas["ColumnRoles"]> | null) {
  const asked: MaskedColumn[][] = [];
  const ask: AskLayout = (columns) => {
    asked.push(columns);
    return Promise.resolve(roles && { name: [1], time: 2, ...roles });
  };
  return { ask, asked };
}

const line = (name: string, change: Partial<Line> = {}): Line => ({
  name,
  bibs: [],
  outcome: "finished",
  seconds: 2400,
  overall: null,
  gender: null,
  inCategory: null,
  category: "",
  ...change,
});

test("names, times, and matches follow the cases of the API", () => {
  for (const [first, second, score] of CASES.likeness) {
    assert.ok(Math.abs(likeness(first, second) - score) < 0.001, `${first} / ${second}`);
  }
  for (const [text, seconds] of CASES.times) {
    assert.equal(parseTime(text), seconds, text);
  }
  for (const item of CASES.certain) {
    const lines = item.lines.map(([name, bib]) => line(name, { bibs: [bib] }));
    const wanted = { user_id: "1", alias: item.names[0]!, names: item.names, bib: item.bib };
    const [found] = matchLines(lines, [{ ...wanted, distance_id: null }]);
    assert.equal(found ? lines.indexOf(found.line) : null, item.line, item.names[0]);
    assert.equal(found?.certain ?? false, item.certain, item.names[0]);
  }
});

test("only the shape of a cell is sent", async () => {
  for (const [text, hidden] of CASES.shapes) {
    const { ask, asked } = model(null);
    await readList([[text, "x"]], ask);
    assert.deepEqual(asked[0]?.[0]?.shapes, [hidden]);
  }
});

test("only known codes in two rows or more are sent", async () => {
  for (const { cells, codes } of CASES.codes) {
    const { ask, asked } = model(null);
    await readList(
      cells.map((cell) => [cell, "x"]),
      ask,
    );
    assert.deepEqual(asked[0]?.[0]?.codes, codes, cells.join());
  }
});

const PRIVATE = [
  ["1", "Rita Lobo", "40:10", "3-M40", "Clube Lobo"],
  ["2", "Bruno Melo", "41:10", "F35", "Clube Melo"],
  ["3", "Eva Pires", "DNF", "SEN", "Clube Pires"],
];

test("a list without titles is read with the answer, and no name leaves", async () => {
  const { ask, asked } = model({ rank: 0, category: 3 });
  const lines = await readList(PRIVATE, ask);
  assert.deepEqual(
    lines.map((item) => [item.name, item.seconds, item.outcome, item.overall]),
    [
      ["Rita Lobo", 2410, "finished", 1],
      ["Bruno Melo", 2470, "finished", 2],
      ["Eva Pires", null, "dnf", 3],
    ],
  );
  assert.deepEqual([lines[0]!.inCategory, lines[0]!.category], [3, "M40"]);
  assert.deepEqual([lines[1]!.inCategory, lines[1]!.category], [null, "F35"]);
  assert.deepEqual(asked, [
    [
      { header: "", hint: "", shapes: ["9"], codes: [] },
      { header: "", hint: "", shapes: ["Aaaa Aaaa", "Aaaaa Aaaa", "Aaa Aaaaa"], codes: [] },
      { header: "", hint: "", shapes: ["99:99", "AAA"], codes: [] },
      { header: "", hint: "", shapes: ["9-A99", "A99", "AAA"], codes: [] },
      { header: "", hint: "", shapes: ["Aaaaa Aaaa", "Aaaaa Aaaaa"], codes: [] },
    ],
  ]);
  assert.doesNotMatch(JSON.stringify(asked), /Rita|Lobo|Melo|Pires|40:10/);
});

test("titles are sent, but not a title with a long number or a row with a runner", async () => {
  const { ask, asked } = model({});
  await readList([["Lugar", "Corredor", "Marca 912345678"], ...PRIVATE], ask);
  assert.deepEqual(
    asked[0]!.map((column) => column.header),
    ["Lugar", "Corredor", "", "", ""],
  );
  await readList([["Geral", "Rita Lobo", "40:10"], ...PRIVATE], ask);
  assert.deepEqual(new Set(asked[1]!.map((column) => column.header)), new Set([""]));
});

test("a name in two columns, two times, and hours with minutes are read", async () => {
  const { ask } = model({ name: [0, 1], time: 3, chip_time: 2, two_part_time: "hours_minutes" });
  const lines = await readList(
    [
      ["Rita", "Lobo", "3:45", "3:46"],
      ["Bruno", "Melo", "", "4:00"],
      ["Eva", "Pires", "4:01:02", "4:02"],
      ["Gil", "Torres", "0:00", "4:05"],
    ],
    ask,
  );
  assert.deepEqual(
    lines.map((item) => [item.name, item.seconds]),
    [
      ["Rita Lobo", 13_500],
      ["Bruno Melo", 14_400],
      ["Eva Pires", 14_462],
      ["Gil Torres", 14_700],
    ],
  );
});

test("known titles and lists without columns ask nobody", async () => {
  const { ask, asked } = model({});
  const known = await readList([["Lugar", "Nome", "Tempo"], ...PRIVATE], ask);
  assert.equal(known.length, 3);
  const plain = await readList([["1 55 Rita Lobo 40:10"], ["2 56 Eva Pires 41:10"]], ask);
  assert.deepEqual(
    plain.map((item) => item.seconds),
    [2410, 2470],
  );
  assert.deepEqual(await readList([], ask), []);
  assert.equal(asked.length, 0);
});

test("without a sound answer the list is read as plain text", async () => {
  for (const roles of [null, { time: 0 }, { name: [0] }]) {
    const lines = await readList(PRIVATE, model(roles).ask);
    assert.deepEqual(
      lines.map((item) => [item.overall, item.seconds]),
      [
        [1, 2410],
        [2, 2470],
        [3, null],
      ],
    );
  }
});

test("a list is sound when most rows are read, in the order of time", () => {
  const placed = (overall: number, seconds: number) => line("Rita Lobo", { overall, seconds });
  assert.equal(isSound(0, []), false);
  assert.equal(
    isSound(
      5,
      [1, 2, 3, 4].map((at) => placed(at, at * 1000)),
    ),
    true,
  );
  assert.equal(
    isSound(
      6,
      [1, 2, 3, 4].map((at) => placed(at, at * 1000)),
    ),
    false,
  );
  assert.equal(isSound(2, [placed(2, 1180), placed(1, 1360)]), true);
  assert.equal(isSound(2, [placed(2, 1180), placed(1, 1361)]), false);
  assert.equal(isSound(2, [placed(1, 1500), placed(1, 1000)]), true);
  assert.equal(isSound(1, [line("77")]), false);
});

test("an answer that is not there yet is asked for again, and not for ever", async () => {
  const waiting = { state: "waiting", columns: null } as const;
  const known = { state: "known", columns: { name: [0], time: 1 } } as Schemas["LayoutState"];
  const waits: number[] = [];
  const sleep = async (ms: number) => void waits.push(ms);
  const answers = [waiting, waiting, known];
  assert.deepEqual(await waitFor(async () => answers.shift()!, sleep), known.columns);
  assert.deepEqual(waits, [2000, 2000]);
  assert.equal(await waitFor(async () => ({ state: "failed", columns: null }), sleep), null);
  assert.equal(waits.length, 2);
  let asked = 0;
  const never = async () => {
    asked += 1;
    return waiting;
  };
  assert.equal(await waitFor(never, sleep), null);
  assert.equal(asked, 20);
});
