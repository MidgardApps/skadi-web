/** The vectors of protocol 1.2, and what a client refuses. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { fromBase64, utf8 } from "./bytes.ts";
import { padded } from "./envelope.ts";
import { newKeyPair, publicKeyOf, seal, type KeyPair, type Sealed } from "./primitives.ts";
import { openAccount, sealAccount } from "./refund.ts";

const read = <T>(name: string) =>
  JSON.parse(readFileSync(new URL(`../../contract/${name}`, import.meta.url), "utf8")) as T;

const { ids, team_key: team } = read<{
  ids: Record<"athlete" | "team", string>;
  team_key: { private_key: string; public_key: string; version: number };
}>("vectors-v1.json");
const { refund: published } = read<{
  refund: {
    id: string;
    amount_cents: number;
    fields: string[];
    context: string;
    plaintext: string;
    ephemeral_private_key: string;
    sealed: Omit<Sealed, "ephemeral_key">;
  };
}>("vectors-v1.2.json");
// The file leaves the public key out. A reader computes it.
const refund = {
  ...published,
  sealed: {
    ...published.sealed,
    ephemeral_key: await publicKeyOf(published.ephemeral_private_key),
  },
};

const key: KeyPair = { privateKey: team.private_key, publicKey: team.public_key };
const address = {
  teamId: ids.team,
  teamKeyVersion: team.version,
  athleteId: ids.athlete,
  id: refund.id,
  amountCents: refund.amount_cents,
};
const account = {
  holder: "Inês D'Ávila Gonçalves",
  iban: "PT50000201231234567890154",
  receipt: { type: "image/webp" as const, file: fromBase64("UklGRg") },
};

test("the published document opens", async () => {
  assert.deepEqual(await openAccount(key, address, refund), account);
});

test("the plaintext is the published one", () => {
  const { holder, iban } = account;
  assert.deepEqual(padded({ holder, iban, receipt: "image/webp,UklGRg" }), utf8(refund.plaintext));
});

test("a sealed account opens again, with and without a receipt", async () => {
  const pair = await newKeyPair();
  const sealed = await sealAccount(pair.publicKey, address, account);
  assert.deepEqual(sealed.fields, ["holder", "iban", "receipt"]);
  assert.equal(sealed.team_key_version, team.version);
  assert.deepEqual(await openAccount(pair, address, sealed), account);
  const plain = { holder: account.holder, iban: account.iban };
  const small = await sealAccount(pair.publicKey, address, plain);
  assert.deepEqual(small.fields, ["holder", "iban"]);
  assert.deepEqual(await openAccount(pair, address, small), plain);
});

test("another request, amount, athlete, or list of fields does not open it", async () => {
  for (const change of [
    { id: ids.team },
    { amountCents: address.amountCents + 1 },
    { athleteId: ids.team },
    { teamId: ids.athlete },
    { teamKeyVersion: team.version + 1 },
  ]) {
    await assert.rejects(openAccount(key, { ...address, ...change }, refund));
  }
  await assert.rejects(openAccount(key, address, { ...refund, fields: ["holder", "iban"] }));
});

/** Seal any values, as a changed client could. */
async function odd(values: Record<string, string>) {
  const fields = Object.keys(values).sort();
  const lines = [
    ids.team,
    team.version,
    ids.athlete,
    refund.id,
    refund.amount_cents,
    fields.join(),
  ];
  const bound = utf8(["skadi/refund/1", ...lines].join("\n"));
  return { fields, sealed: await seal(key.publicKey, padded(values), bound) };
}

test("values that no client writes are refused", async () => {
  const { holder, iban } = account;
  assert.equal((await openAccount(key, address, await odd({ holder, iban }))).iban, iban);
  for (const values of [
    { holder },
    { iban },
    { holder: "x".repeat(501), iban },
    { holder, iban: "PT50000201231234567890155" },
    { holder, iban, receipt: "text/html,UklGRg" },
    { holder, iban, receipt: "image/webp" },
  ]) {
    await assert.rejects(openAccount(key, address, await odd(values as Record<string, string>)));
  }
});

test("a receipt that is too large is refused before it is sealed", async () => {
  const receipt = { type: "application/pdf" as const, file: new Uint8Array(1_600_000) };
  await assert.rejects(sealAccount(key.publicKey, address, { ...account, receipt }), /demasiado/);
});
