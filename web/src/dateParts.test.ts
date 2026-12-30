import assert from "node:assert/strict";
import test from "node:test";

import {
  daysOf,
  isWhole,
  joinDate,
  MONTHS,
  raceYears,
  splitDate,
  withYearOf,
  yearsFrom,
} from "./dateParts.ts";

test("the months have their names, with a capital letter", () => {
  assert.equal(MONTHS.length, 12);
  assert.deepEqual(MONTHS[0], ["01", "Janeiro"]);
  assert.deepEqual(MONTHS[8], ["09", "Setembro"]);
  assert.deepEqual(MONTHS[11], ["12", "Dezembro"]);
});

test("a date splits into its parts and joins again", () => {
  assert.deepEqual(splitDate(""), { year: "", month: "", day: "" });
  assert.deepEqual(splitDate("2027-03"), { year: "2027", month: "03", day: "" });
  for (const value of ["", "2027", "2027-03", "2027-03-07", "1990-12-31"]) {
    assert.equal(joinDate(splitDate(value)), value);
  }
});

test("a later part needs the ones before it", () => {
  assert.equal(joinDate({ year: "", month: "03", day: "07" }), "");
  assert.equal(joinDate({ year: "2027", month: "", day: "07" }), "2027");
});

test("a month has its days, and a day never passes the end of the month", () => {
  assert.equal(daysOf("2027", "02").length, 28);
  assert.equal(daysOf("2028", "02").at(-1), "29");
  assert.equal(daysOf("2027", "04").at(-1), "30");
  assert.deepEqual(daysOf("2027", "12").slice(0, 2), ["01", "02"]);
  assert.equal(daysOf("2027", "12").length, 31);
  // Without a month, every day is possible.
  assert.equal(daysOf("2027", "").length, 31);
  assert.equal(daysOf("", "02").length, 31);
  assert.equal(joinDate({ year: "2027", month: "02", day: "31" }), "2027-02-28");
  assert.equal(joinDate({ year: "2028", month: "02", day: "31" }), "2028-02-29");
});

test("only a date with three parts is whole", () => {
  assert.deepEqual(["", "2027", "2027-03", "2027-03-07"].map(isWhole), [false, false, false, true]);
});

test("years count up or down, both ends included", () => {
  assert.deepEqual(yearsFrom(2025, 2027), ["2025", "2026", "2027"]);
  assert.deepEqual(yearsFrom(2027, 2025), ["2027", "2026", "2025"]);
  assert.deepEqual(yearsFrom(2027, 2027), ["2027"]);
  assert.deepEqual(raceYears(2027), ["2026", "2027", "2028", "2029", "2030"]);
});

test("a stored year that is not offered is added, so the date still shows", () => {
  const years = ["2026", "2027"];
  assert.deepEqual(withYearOf(years, "2010-05-01"), ["2010", "2026", "2027"]);
  assert.equal(withYearOf(years, "2027-05-01"), years);
  assert.equal(withYearOf(years, ""), years);
});
