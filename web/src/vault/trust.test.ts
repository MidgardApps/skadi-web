import assert from "node:assert/strict";
import test from "node:test";

import { userFingerprint } from "../crypto/envelope.ts";
import { newKeyPair } from "../crypto/primitives.ts";
import { ids } from "../test/data.ts";
import { vaultOf } from "../test/people.ts";
import { ownKeys, type Content } from "./content.ts";
import { checkAdmin, printOfAdmin, trustAdmin } from "./trust.ts";

const admin = (user_id: string, public_key: string | null) => ({
  user_id,
  alias: "Alguém",
  public_key,
  has_key: false,
});

test("only a compared key that did not change is known", async () => {
  const { open } = await vaultOf();
  const own = ownKeys(open).publicKey;
  const knows = (people: Content["people"]): Content => ({ ...open.content, people });
  const check = (content: Content, key: string | null, user: string = ids.rui) =>
    checkAdmin(content, ids.ana, admin(user, key));
  const compared = knows({ [ids.rui]: { public_key: "K", compared: true } });
  assert.equal(check(compared, "K"), "known");
  assert.equal(check(compared, "other"), "changed");
  assert.equal(check(compared, null), "no-vault");
  assert.equal(check(knows({ [ids.rui]: { public_key: "K", compared: false } }), "K"), "new");
  assert.equal(check(knows({}), "K"), "new");
  assert.equal(check(knows(undefined), "K"), "first-use");
  assert.equal(check(compared, own, ids.ana), "self");
  assert.equal(check(compared, "other", ids.ana), "changed");
});

test("a compared key replaces the one that changed and leaves the other people alone", async () => {
  const { open } = await vaultOf();
  const { publicKey } = await newKeyPair();
  const kept = { public_key: "Z", compared: true };
  const before = {
    ...open,
    content: { ...open.content, people: { zed: kept, [ids.rui]: { ...kept, public_key: "K" } } },
  };
  const after = await trustAdmin(before, admin(ids.rui, publicKey));
  assert.deepEqual(after.content.people, {
    zed: kept,
    [ids.rui]: { public_key: publicKey, compared: true },
  });
  assert.throws(() => trustAdmin(open, admin(ids.rui, null)), /ainda não tem cofre/);
});

test("the fingerprint belongs to the person and to the key", async () => {
  const { publicKey } = await newKeyPair();
  const print = await printOfAdmin(admin(ids.rui, publicKey));
  assert.equal(print, await userFingerprint(ids.rui, publicKey));
  assert.notEqual(print, await printOfAdmin(admin(ids.ana, publicKey)));
});
