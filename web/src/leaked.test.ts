import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, test } from "node:test";

import { newPasswordOf } from "./leaked.ts";

const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
});

const PASSWORD = "tres palavras soltas";
const HASH = createHash("sha1").update(PASSWORD).digest("hex").toUpperCase();

function form(): FormData {
  const values = new FormData();
  values.set("password", PASSWORD);
  return values;
}

/** Answer every question with some lines, and keep what was asked. */
function answer(lines: string[], status = 200) {
  const asked: { address: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (address: string, init: RequestInit) => {
    asked.push({ address, init });
    return new Response(lines.join("\r\n"), { status });
  }) as typeof fetch;
  return asked;
}

test("a password from a leak is refused, and only five characters of its hash leave", async () => {
  const asked = answer([`${"0".repeat(35)}:7`, `${HASH.slice(5)}:12`]);
  await assert.rejects(newPasswordOf(form()), /palavras-passe roubadas/);
  assert.equal(asked.length, 1);
  assert.equal(asked[0]!.address, `https://api.pwnedpasswords.com/range/${HASH.slice(0, 5)}`);
  assert.equal(asked[0]!.init.credentials, "omit");
  assert.equal(asked[0]!.init.referrerPolicy, "no-referrer");
  assert.deepEqual(asked[0]!.init.headers, { "Add-Padding": "true" });
  assert.ok(!JSON.stringify(asked).includes(HASH.slice(5)));
});

test("a password that is in no leak is returned, also when a line only fills the answer", async () => {
  answer([`${"0".repeat(35)}:7`, `${HASH.slice(5)}:0`]);
  assert.equal(await newPasswordOf(form()), PASSWORD);
});

test("without an answer the password counts, and the server decides", async () => {
  answer([`${HASH.slice(5)}:12`], 503);
  assert.equal(await newPasswordOf(form()), PASSWORD);
  globalThis.fetch = async () => {
    throw new TypeError("offline");
  };
  assert.equal(await newPasswordOf(form()), PASSWORD);
});
