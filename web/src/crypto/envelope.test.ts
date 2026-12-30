import assert from "node:assert/strict";
import test from "node:test";

import { askPasskey } from "../vault/passkey.ts";
import { canonical, context, instant, toBase64, utf8 } from "./bytes.ts";
import { openEnvelope, sealEnvelope, type Envelope } from "./envelope.ts";
import { newKeyPair, seal, type PublicKeys } from "./primitives.ts";
import { wrappingKey } from "./vault.ts";

const ID = "00000000-0000-4000-8000-0000000000a1";
const address = {
  id: ID,
  team_id: ID,
  team_key_version: 1,
  race_id: ID,
  distance_id: ID,
  athlete_id: ID,
  fields: ["full_name", "phone"] as Envelope["fields"],
  expires_at: "2030-01-01T00:00:00Z",
};

/** Seal a plaintext of our choice, as a server or a bad client could. */
async function forge(team: PublicKeys, plaintext: unknown): Promise<Envelope> {
  const full = {
    ...address,
    fields: [...address.fields].sort(),
    expires_at: instant(address.expires_at),
  };
  const bound = (protocol: number) =>
    context(
      `skadi/envelope/${protocol}`,
      full.team_id,
      full.team_key_version,
      full.race_id,
      full.distance_id,
      full.athlete_id,
      full.id,
      full.fields.join(","),
      full.expires_at,
    );
  const body = utf8(canonical(plaintext as never));
  return { ...full, sealed: await seal(team, body, bound) };
}

test("only the fields that the envelope names are kept, and each is short text", async () => {
  const pair = await newKeyPair();
  const keep = await forge(pair, {
    fields: { full_name: "Ana", phone: "+351", tax_number: "123" },
  });
  assert.deepEqual(await openEnvelope(pair, keep), { full_name: "Ana", phone: "+351" });
  const bad: unknown[] = [
    { fields: { full_name: "Ana" } },
    { fields: { full_name: "Ana", phone: 5 } },
    { fields: { full_name: "Ana", phone: null } },
    { fields: { full_name: "Ana", phone: "x".repeat(501) } },
    { fields: "x" },
    { fields: null },
    null,
  ];
  for (const plaintext of bad) {
    await assert.rejects(openEnvelope(pair, await forge(pair, plaintext)));
  }
  const edge = await forge(pair, { fields: { full_name: "a", phone: "x".repeat(500) } });
  assert.equal((await openEnvelope(pair, edge)).phone?.length, 500);
});

test("a field that the profile does not have is not sealed as an empty text", async () => {
  const pair = await newKeyPair();
  await assert.rejects(sealEnvelope(pair, address, { full_name: "Ana" }), /no value for phone/);
});

test("a derivation has one lane, as the protocol says", async () => {
  const kdf = {
    name: "argon2id",
    memory_kib: 65_536,
    passes: 3,
    lanes: 1,
    salt: "AAAAAAAAAAAAAAAAAAAAAA",
  } as const;
  for (const lanes of [0, 2, 1_000_000]) {
    await assert.rejects(wrappingKey("x", { ...kdf, lanes: lanes as 1 }), /not allowed/);
  }
});

test("a passkey secret is the view that the authenticator gave, not its whole buffer", async () => {
  const buffer = new Uint8Array(16).map((_, index) => index);
  const first = buffer.subarray(4, 12);
  const credential = {
    rawId: new Uint8Array([1, 2, 3]).buffer,
    getClientExtensionResults: () => ({ prf: { results: { first } } }),
  };
  Object.defineProperty(globalThis.navigator, "credentials", {
    value: { get: async () => credential },
    configurable: true,
  });
  const secret = await askPasskey(toBase64(new Uint8Array([1, 2, 3])));
  assert.deepEqual([...secret.prf], [4, 5, 6, 7, 8, 9, 10, 11]);
});
