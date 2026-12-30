/** The vectors of protocol 2, and what happens when one of its two secrets is wrong. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { oldPair } from "../test/people.ts";
import { concat, fromBase64, toBase64, utf8, type Bytes } from "./bytes.ts";
import {
  fingerprint,
  giveKey,
  KeyMismatch,
  openEnvelope,
  sealEnvelope,
  takeKey,
  userFingerprint,
  ofTeam,
} from "./envelope.ts";
import {
  kemPairOf,
  newKeyPair,
  seal,
  unseal,
  publicKeyOf,
  type KeyPair,
  type Protocol,
  type Sealed,
} from "./primitives.ts";

type Keys = Record<
  "private_key" | "public_key" | "kem_seed" | "kem_public_key" | "fingerprint",
  string
>;
interface Message {
  context: string;
  plaintext: string;
  ephemeral_private_key: string;
  kem_random: string;
  sealed: Sealed;
}

const { ids, admin, team, ...messages } = JSON.parse(
  readFileSync(new URL("../../contract/vectors-v2.json", import.meta.url), "utf8"),
) as {
  ids: { team: string; admin: string; team_key_version: number };
  admin: Keys;
  team: Keys;
  team_key: Message;
  envelope: Message;
  refund: Message;
};

const pairOf = (keys: Keys): KeyPair => ({
  publicKey: keys.public_key,
  privateKey: keys.private_key,
  kemPublicKey: keys.kem_public_key,
  kemSeed: keys.kem_seed,
});
const adminPair = pairOf(admin);
const teamPair = pairOf(team);
const info = { ...ofTeam(ids.team), version: ids.team_key_version, ...teamPair };

/** A context that only protocol 2 may ask for. */
const only2 = (message: Message) => (protocol: Protocol) => {
  assert.equal(protocol, 2);
  return utf8(message.context);
};

const cases: [string, Message, KeyPair][] = [
  ["team key", messages.team_key, adminPair],
  ["envelope", messages.envelope, teamPair],
  ["refund", messages.refund, teamPair],
];

test("the published messages are sealed to the same bytes, and open", async () => {
  for (const [name, message, receiver] of cases) {
    const once = {
      pair: {
        publicKey: message.sealed.ephemeral_key,
        privateKey: message.ephemeral_private_key,
      },
      iv: fromBase64(message.sealed.iv),
      kemRandom: fromBase64(message.kem_random),
    };
    const plaintext = fromBase64(message.plaintext);
    const sealed = await seal(receiver, plaintext, only2(message), once);
    assert.deepEqual(sealed, message.sealed, name);
    assert.deepEqual(await unseal(receiver, message.sealed, only2(message)), plaintext, name);
  }
});

test("the published fingerprints cover both keys", async () => {
  assert.equal(await userFingerprint(ids.admin, adminPair), admin.fingerprint);
  assert.equal(await fingerprint(ofTeam(ids.team), teamPair), team.fingerprint);
  assert.notEqual(await fingerprint(ofTeam(ids.team), oldPair(teamPair)), team.fingerprint);
  assert.equal(kemPairOf(fromBase64(team.kem_seed)).kemPublicKey, team.kem_public_key);
});

test("a message does not open with one of the two secrets wrong", async () => {
  const { sealed } = messages.envelope;
  const open = (own: KeyPair, message: Sealed) => unseal(own, message, only2(messages.envelope));
  const other = await newKeyPair();
  await assert.rejects(open({ ...teamPair, privateKey: other.privateKey }, sealed));
  await assert.rejects(open({ ...teamPair, kemSeed: other.kemSeed }, sealed));
  await assert.rejects(open({ ...teamPair, kemSeed: null }, sealed), /needs a key of protocol 2/);
  const changed: Bytes = fromBase64(sealed.kem_ciphertext!);
  changed[0]! ^= 1;
  await assert.rejects(open(teamPair, { ...sealed, kem_ciphertext: toBase64(changed) }));
});

test("without its second part a message is one of protocol 1, and does not open", async () => {
  const { sealed, context } = messages.envelope;
  const asked: Protocol[] = [];
  const bound = (protocol: Protocol) => {
    asked.push(protocol);
    return utf8(context);
  };
  await assert.rejects(unseal(teamPair, { ...sealed, kem_ciphertext: null }, bound));
  assert.deepEqual(asked, [1]);
});

test("the published team key opens, and both of its keys have to be the listed ones", async () => {
  const taken = await takeKey(adminPair, messages.team_key.sealed, info, ids.admin);
  assert.deepEqual(taken, teamPair);
  for (const lie of [
    { kemPublicKey: admin.kem_public_key },
    { kemPublicKey: null },
    { publicKey: admin.public_key },
  ]) {
    await assert.rejects(
      takeKey(adminPair, messages.team_key.sealed, { ...info, ...lie }, ids.admin),
      KeyMismatch,
    );
  }
});

test("a copy has the protocol of the team key, and never a weaker one", async () => {
  await assert.rejects(
    giveKey(teamPair, { id: ids.admin, ...oldPair(adminPair) }, ofTeam(ids.team), 2),
    /no key of protocol 2/,
  );
  const wrap = await giveKey(teamPair, { id: ids.admin, ...adminPair }, ofTeam(ids.team), 2);
  assert.ok(wrap.kem_ciphertext);
  const second = { ...info, version: 2 };
  assert.deepEqual(await takeKey(adminPair, wrap, second, ids.admin), teamPair);
  await assert.rejects(takeKey(adminPair, wrap, second, ids.team), "it is for one admin");
  // A key of protocol 1 stays one, also for an admin who has both keys.
  const old = await giveKey(
    oldPair(teamPair),
    { id: ids.admin, ...adminPair },
    ofTeam(ids.team),
    1,
  );
  assert.equal("kem_ciphertext" in old, false);
  const listed = {
    ...ofTeam(ids.team),
    version: 1,
    publicKey: team.public_key,
    kemPublicKey: null,
  };
  assert.deepEqual(await takeKey(adminPair, old, listed, ids.admin), oldPair(teamPair));
});

test("a damaged private key is refused, wherever the damage is", async () => {
  const key = fromBase64(team.private_key);
  const changed = (at: number, value: number): Bytes => {
    const copy = key.slice();
    copy[at] = value;
    return copy;
  };
  const head = key.indexOf(0x04, 20);
  const bad: [string, Bytes][] = [
    ["empty", key.slice(0, 0)],
    ["one byte", key.slice(0, 1)],
    ["cut in the scalar", key.slice(0, 40)],
    ["another outer kind", changed(0, 0x31)],
    ["another wrapped kind", changed(head, 0x03)],
    ["a length of three bytes", changed(1, 0x83)],
    ["a length past the end", changed(1, 0x82)],
  ];
  for (const [name, bytes] of bad) {
    await assert.rejects(publicKeyOf(toBase64(bytes)), /not a (P-256 )?private key/, name);
  }
  assert.equal(await publicKeyOf(team.private_key), team.public_key);
});

test("two messages with the same content share nothing", async () => {
  const address = {
    id: ids.admin,
    team_id: ids.team,
    team_key_version: 2,
    race_id: ids.team,
    distance_id: ids.team,
    athlete_id: ids.admin,
    fields: ["full_name" as const],
    expires_at: "2027-01-01T00:00:00Z",
  };
  const profile = { full_name: "Ana" };
  const one = await sealEnvelope(teamPair, address, profile);
  const two = await sealEnvelope(teamPair, address, profile);
  for (const part of ["ephemeral_key", "kem_ciphertext", "iv", "ciphertext"] as const) {
    assert.notEqual(one.sealed[part], two.sealed[part], part);
  }
  assert.deepEqual(await openEnvelope(teamPair, one), profile);
  // The plaintext of a team key is the seed, and then the key on the curve.
  assert.deepEqual(
    fromBase64(messages.team_key.plaintext),
    concat(fromBase64(team.kem_seed), fromBase64(team.private_key)),
  );
});
