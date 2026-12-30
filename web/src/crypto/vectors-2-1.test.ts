/** The vectors of protocol 2.1: the key of a section, and an envelope for it. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { oldPair } from "../test/people.ts";
import { fromBase64, utf8 } from "./bytes.ts";
import {
  checkAddress,
  fingerprint,
  giveKey,
  KeyMismatch,
  ofTeam,
  openEnvelope,
  sealEnvelope,
  takeKey,
  type Envelope,
} from "./envelope.ts";
import { publicKeyOf, seal, unseal, type KeyPair, type Sealed } from "./primitives.ts";

type Keys = Record<"private_key" | "public_key" | "kem_seed" | "kem_public_key", string>;
interface Message {
  context: string;
  refused_contexts: Record<string, string>;
  plaintext: string;
  ephemeral_private_key: string;
  kem_random: string;
  sealed: Omit<Sealed, "ephemeral_key">;
}

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../contract/${name}`, import.meta.url), "utf8"));
const { ids, section, ...messages } = read("vectors-v2.1.json") as {
  ids: { team: string; section: string; admin: string; section_key_version: number };
  section: Keys & { fingerprint: string };
  section_key: Message;
  envelope: Message;
};
// The admin is the one of protocol 2.
const { admin } = read("vectors-v2.json") as { admin: Keys };

const pairOf = (keys: Keys): KeyPair => ({
  publicKey: keys.public_key,
  privateKey: keys.private_key,
  kemPublicKey: keys.kem_public_key,
  kemSeed: keys.kem_seed,
});
const adminPair = pairOf(admin);
const sectionPair = pairOf(section);
const owner = { teamId: ids.team, sectionId: ids.section };
const version = ids.section_key_version;

/** The file leaves the public part of the one-time key out. */
async function sealedOf(message: Message): Promise<Sealed> {
  return { ...message.sealed, ephemeral_key: await publicKeyOf(message.ephemeral_private_key) };
}

const cases: [string, Message, KeyPair][] = [
  ["section key", messages.section_key, adminPair],
  ["envelope", messages.envelope, sectionPair],
];

test("the published messages are sealed to the same bytes, and only their own context opens them", async () => {
  for (const [name, message, receiver] of cases) {
    const sealed = await sealedOf(message);
    const bound = () => utf8(message.context);
    const once = {
      pair: { publicKey: sealed.ephemeral_key, privateKey: message.ephemeral_private_key },
      iv: fromBase64(sealed.iv),
      kemRandom: fromBase64(message.kem_random),
    };
    const plaintext = fromBase64(message.plaintext);
    assert.deepEqual(await seal(receiver, plaintext, bound, once), sealed, name);
    assert.deepEqual(await unseal(receiver, sealed, bound), plaintext, name);
    const refused = Object.entries(message.refused_contexts);
    assert.equal(refused.length, 2, name);
    for (const [why, context] of refused) {
      await assert.rejects(
        unseal(receiver, sealed, () => utf8(context)),
        `${name}: ${why}`,
      );
    }
  }
});

test("the client builds the published contexts itself", async () => {
  const wrap = await sealedOf(messages.section_key);
  const listed = { ...owner, version, ...sectionPair };
  assert.deepEqual(await takeKey(adminPair, wrap, listed, ids.admin), sectionPair);
  for (const lie of [ofTeam(ids.team), { sectionId: ids.team }, { version: version + 1 }]) {
    await assert.rejects(takeKey(adminPair, wrap, { ...listed, ...lie }, ids.admin));
  }
  await assert.rejects(
    takeKey(adminPair, wrap, { ...listed, publicKey: admin.public_key }, ids.admin),
    KeyMismatch,
  );
  const [, team, part, number, race, distance, athlete, id, fields, expires] =
    messages.envelope.context.split("\n") as [string, ...string[]];
  const envelope = {
    id: id!,
    team_id: team!,
    section_id: part!,
    team_key_version: Number(number),
    race_id: race!,
    distance_id: distance!,
    athlete_id: athlete!,
    fields: fields!.split(",") as Envelope["fields"],
    expires_at: expires!,
    sealed: await sealedOf(messages.envelope),
  };
  const profile = await openEnvelope(sectionPair, envelope);
  assert.deepEqual(Object.keys(profile).sort(), envelope.fields);
  // The same data with the section left out, or another one, is another message.
  await assert.rejects(openEnvelope(sectionPair, { ...envelope, section_id: null }));
  await assert.rejects(openEnvelope(sectionPair, { ...envelope, section_id: ids.team }));
  const asked = {
    ...owner,
    keyVersion: version,
    raceId: race!,
    athleteId: athlete!,
    distanceId: distance!,
    now: Date.parse(expires!) - 1,
  };
  assert.equal(checkAddress(envelope, asked), true);
  assert.equal(checkAddress(envelope, { ...asked, sectionId: null }), false);
  assert.equal(checkAddress({ ...envelope, section_id: undefined }, asked), false);
});

test("the published fingerprint names the section, and not the team", async () => {
  assert.equal(await fingerprint(owner, sectionPair), section.fingerprint);
  assert.notEqual(await fingerprint(ofTeam(ids.section), sectionPair), section.fingerprint);
});

test("a key of a section is never one of protocol 1", async () => {
  const old = oldPair(sectionPair);
  const receiver = { id: ids.admin, ...adminPair };
  await assert.rejects(giveKey(old, receiver, owner, 1), /needs protocol 2/);
  await assert.rejects(fingerprint(owner, old), /needs protocol 2/);
  const address = {
    id: ids.admin,
    team_id: ids.team,
    section_id: ids.section,
    team_key_version: 1,
    race_id: ids.team,
    distance_id: ids.team,
    athlete_id: ids.admin,
    fields: ["full_name" as const],
    expires_at: "2027-01-01T00:00:00Z",
  };
  await assert.rejects(sealEnvelope(old, address, { full_name: "Ana" }), /needs protocol 2/);
});
