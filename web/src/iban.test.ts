import assert from "node:assert/strict";
import test from "node:test";

import { formatIban, readIban } from "./iban.ts";

test("a right number loses its spaces", () => {
  assert.equal(readIban(" pt50 0002 0123 1234 5678 9015 4 "), "PT50000201231234567890154");
  assert.equal(readIban("GB82 WEST 1234 5698 7654 32"), "GB82WEST12345698765432");
  assert.equal(readIban("DE89370400440532013000"), "DE89370400440532013000");
});

test("a typing mistake is found", () => {
  for (const text of [
    "",
    "PT50",
    "PT50 0002 0123 1234 5678 9015 5",
    "PT50 0002 0123 1234 5678 9051 4",
    "PT50-0002-0123-1234-5678-9015-4",
    "GB82 TEST 1234 5698 7654 32",
    "0050 0002 0123 1234 5678 9015 4",
  ]) {
    assert.equal(readIban(text), null, text);
  }
});

test("a number with right digits and a wrong length for its country is refused", () => {
  // 97 more leaves the rest of the division as it is, and one more digit makes it too long.
  const digits = (text: string) => BigInt([...text].map((c) => Number.parseInt(c, 36)).join(""));
  const body = "0002012312345678901540";
  const check = 98n - (digits(`${body}PT00`) % 97n);
  assert.equal(readIban(`PT${String(check).padStart(2, "0")}${body}`), null);
  const other = 98n - (digits(`${body}XK00`) % 97n);
  assert.notEqual(readIban(`XK${String(other).padStart(2, "0")}${body}`), null);
});

test("the number is written in groups of four", () => {
  assert.equal(formatIban("PT50000201231234567890154"), "PT50 0002 0123 1234 5678 9015 4");
});
