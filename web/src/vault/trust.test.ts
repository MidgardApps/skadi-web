import assert from "node:assert/strict";
import test from "node:test";

import { ofTeam, userFingerprint } from "../crypto/envelope.ts";
import { newKeyPair, type PublicKeys } from "../crypto/primitives.ts";
import { ids } from "../test/data.ts";
import { adminKey, oldPair, person, vaultOf } from "../test/people.ts";
import { ownKeys, type Content } from "./content.ts";
import { checkAdmin, checkOwner, printOfAdmin, rememberKey, trustAdmin } from "./trust.ts";

const admin = (user_id: string, keys: PublicKeys | null) => adminKey(user_id, "Alguém", keys);
const K = { publicKey: "K", kemPublicKey: "K2" };
const OTHER = { publicKey: "other", kemPublicKey: "K2" };

test("only a compared key that did not change is known", async () => {
  const { open } = await vaultOf();
  const own = ownKeys(open);
  const knows = (people: Content["people"]): Content => ({ ...open.content, people });
  const check = (content: Content, key: PublicKeys | null, user: string = ids.rui) =>
    checkAdmin(content, ids.ana, admin(user, key));
  const compared = knows({ [ids.rui]: person(K, true) });
  assert.equal(check(compared, K), "known");
  assert.equal(check(compared, OTHER), "changed");
  assert.equal(check(compared, null), "no-vault");
  assert.equal(check(knows({ [ids.rui]: person(K, false) }), K), "new");
  assert.equal(check(knows({}), K), "new");
  assert.equal(check(knows(undefined), K), "first-use");
  assert.equal(check(compared, own, ids.ana), "self");
  assert.equal(check(compared, OTHER, ids.ana), "changed");
});

test("a compared key replaces the one that changed and leaves the other people alone", async () => {
  const { open } = await vaultOf();
  const keys = await newKeyPair();
  const kept = { public_key: "Z", compared: true };
  const before = {
    ...open,
    content: { ...open.content, people: { zed: kept, [ids.rui]: { ...kept, public_key: "K" } } },
  };
  const after = await trustAdmin(before, admin(ids.rui, keys));
  assert.deepEqual(after.content.people, {
    zed: kept,
    [ids.rui]: person(keys, true),
  });
  assert.throws(() => trustAdmin(open, admin(ids.rui, null)), /ainda não tem cofre/);
});

test("the fingerprint belongs to the person and to the key", async () => {
  const keys = await newKeyPair();
  const print = await printOfAdmin(admin(ids.rui, keys));
  assert.equal(print, await userFingerprint(ids.rui, keys));
  assert.notEqual(print, await printOfAdmin(admin(ids.ana, keys)));
});

test("a second key that is new or changed needs another comparison", async () => {
  const { open } = await vaultOf();
  const check = (remembered: PublicKeys, listed: PublicKeys) =>
    checkAdmin(
      { ...open.content, people: { [ids.rui]: person(remembered, true) } },
      ids.ana,
      admin(ids.rui, listed),
    );
  const first = { publicKey: "K", kemPublicKey: null };
  assert.equal(check(first, first), "known");
  assert.equal(check(first, K), "new");
  assert.equal(check(K, { ...K, kemPublicKey: "swapped" }), "changed");
  assert.equal(check(K, first), "changed");
  // A vault from before protocol 2 wrote nothing about a second key.
  const before = { ...open.content, people: { [ids.rui]: { public_key: "K", compared: true } } };
  assert.equal(checkAdmin(before, ids.ana, admin(ids.rui, first)), "known");
  assert.equal(checkAdmin(before, ids.ana, admin(ids.rui, K)), "new");
});

test("the server may not know the own second key yet, and may not list another one", async () => {
  const { open } = await vaultOf();
  const own = ownKeys(open);
  const check = (listed: PublicKeys) => checkAdmin(open.content, ids.ana, admin(ids.ana, listed));
  assert.equal(check(own), "self");
  assert.equal(check(oldPair(own)), "self");
  assert.equal(check({ ...own, kemPublicKey: "swapped" }), "changed");
  assert.equal(check({ ...own, publicKey: "swapped" }), "changed");
});

test("a team with a key of protocol 2 never goes back to protocol 1", async () => {
  const { open } = await vaultOf();
  const keys = await newKeyPair();
  const old = oldPair(keys);
  assert.equal((await checkOwner(open, ofTeam(ids.team), old)).trust, "new");
  const first = await rememberKey(ofTeam(ids.team), old)(open);
  assert.deepEqual(first.content.kem_teams, []);
  assert.equal((await checkOwner(first, ofTeam(ids.team), old)).trust, "known");
  assert.equal((await checkOwner(first, ofTeam(ids.team), keys)).trust, "changed");
  const second = await rememberKey(ofTeam(ids.team), keys)(first);
  assert.deepEqual(second.content.kem_teams, [ids.team]);
  assert.equal((await checkOwner(second, ofTeam(ids.team), keys)).trust, "known");
  await assert.rejects(checkOwner(second, ofTeam(ids.team), old), /mais fraca/);
  assert.equal((await checkOwner(second, ofTeam(ids.other), old)).trust, "new");
  // Another key of protocol 2 is the usual change, and the team stays in the list once.
  const third = await rememberKey(ofTeam(ids.team), await newKeyPair())(second);
  assert.deepEqual(third.content.kem_teams, [ids.team]);
});
