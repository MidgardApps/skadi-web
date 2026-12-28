import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { keysAfter, type Handover } from "./audit.ts";
import { context, toBase64 } from "./bytes.ts";

const { handover } = JSON.parse(readFileSync("contract/vectors-v1.1.json", "utf8")) as {
  handover: Handover;
};
const OLD = handover.old_public_key;
const NEW = handover.public_key;
const EC = { name: "ECDSA", namedCurve: "P-256" };

/** Sign a change with a key of the test. */
async function change(from: CryptoKeyPair, to: string, sequence: number): Promise<Handover> {
  const value = context("skadi/audit-key-change/1", sequence, to);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    from.privateKey,
    value,
  );
  return {
    old_public_key: await publicText(from),
    public_key: to,
    from_sequence: sequence,
    signature: toBase64(new Uint8Array(signature)),
  };
}
const publicText = async (pair: CryptoKeyPair) =>
  toBase64(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
const newPair = () => crypto.subtle.generateKey(EC, true, ["sign", "verify"]);

test("the vector: the new key signs from its sequence on", async () => {
  for (const public_key of [OLD, ""]) {
    const keyAt = await keysAfter({ sequence: 0, public_key }, [handover], NEW);
    assert.deepEqual([1, 2, 3].map(keyAt!), [OLD, NEW, NEW]);
  }
});

test("a device that already has the new key needs no change", async () => {
  const keyAt = await keysAfter({ sequence: 5, public_key: NEW }, [handover], NEW);
  assert.equal(keyAt!(6), NEW);
});

test("a log without changes has one key, and another key is refused", async () => {
  assert.equal((await keysAfter({ sequence: 0, public_key: "" }, [], NEW))!(1), NEW);
  assert.equal((await keysAfter({ sequence: 3, public_key: NEW }, [], NEW))!(4), NEW);
  assert.equal(await keysAfter({ sequence: 3, public_key: OLD }, [], NEW), null);
});

test("a change that the old key did not sign, or that reaches back, is refused", async () => {
  const copy = { sequence: 0, public_key: OLD };
  assert.equal(await keysAfter(copy, [{ ...handover, from_sequence: 3 }], NEW), null);
  assert.equal(await keysAfter({ ...copy, sequence: 2 }, [handover], NEW), null);
  // The entry after the last one of the device can be the first of the new key.
  assert.equal((await keysAfter({ ...copy, sequence: 1 }, [handover], NEW))!(2), NEW);
  // The changes end at another key than the one of the log.
  assert.equal(await keysAfter(copy, [handover], OLD), null);
});

test("several changes are followed in order, also two for the same entry", async () => {
  const [one, two, three] = [await newPair(), await newPair(), await newPair()];
  const last = await publicText(three);
  const first = await change(one, await publicText(two), 4);
  const second = await change(two, last, 4);
  const copy = { sequence: 1, public_key: await publicText(one) };
  const keyAt = await keysAfter(copy, [first, second], last);
  assert.deepEqual([3, 4].map(keyAt!), [copy.public_key, last]);
  assert.equal(await keysAfter(copy, [second, first], last), null);
  // The second one starts before the first.
  assert.equal(await keysAfter(copy, [first, await change(two, last, 3)], last), null);
  // A later device starts in the middle of the list.
  const middle = { sequence: 3, public_key: await publicText(two) };
  assert.equal((await keysAfter(middle, [first, second], last))!(4), last);
});
