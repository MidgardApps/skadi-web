import assert from "node:assert/strict";
import test from "node:test";

import { all, attribute, readElements } from "./elements.ts";

const refused = /não pôde ser lido/;

test("elements keep their order, their text, and their attributes", () => {
  const root = readElements(
    `\uFEFF<?xml version="1.0"?><!-- <a> --><x:gpx xmlns:x="u"><pt lat = "1" lon='2'><ele>3</ele></pt>` +
      `<seg><pt lat="4"/></seg><type><![CDATA[trail <run>]]></type></x:gpx>\n`,
  );
  assert.deepEqual(
    root.children.map((item) => item.name),
    ["gpx"],
  );
  const points = all(root, "pt");
  assert.deepEqual(
    points.map((item) => [attribute(item, "lat"), attribute(item, "lon")]),
    [
      ["1", "2"],
      ["4", null],
    ],
  );
  assert.equal(points[0]?.children[0]?.text, "3");
  assert.equal(all(root, "type")[0]?.text, "trail <run>");
});

test("a quoted value may hold the end of a tag and the other quote", () => {
  const [item] = readElements(`<a t="x > ' y" u='"'>z</a>`).children;
  assert.ok(item);
  assert.equal(attribute(item, "t"), "x > ' y");
  assert.equal(attribute(item, "u"), '"');
  assert.equal(item.text, "z");
});

test("a file that ends early or does not nest is refused", () => {
  for (const text of ["<a>", "<a><b></a></b>", "</a>", "<a", `<a t="1>`, "<!-- a", "<a></a></a>"]) {
    assert.throws(() => readElements(text), refused, text);
  }
});

test("a long file without an end is refused at once", () => {
  const started = performance.now();
  for (const text of ["<a ".repeat(300_000), `<a ${'"'.repeat(999_999)}`, "<a>".repeat(300_000)]) {
    assert.throws(() => readElements(text), refused);
  }
  assert.ok(performance.now() - started < 3000);
});
