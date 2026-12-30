import assert from "node:assert/strict";
import test from "node:test";

import type { Schemas } from "../api/client.ts";
import { fingerprint, ofTeam, takeKey } from "../crypto/envelope.ts";
import { newKeyPair, type PublicKeys } from "../crypto/primitives.ts";
import { fakeApi } from "../test/fakeApi.ts";
import { ids } from "../test/data.ts";
import { adminKey, oldPair, person, teamKeyFor, vaultOf } from "../test/people.ts";
import { ownKeys } from "./content.ts";
import { keysOf } from "./keys.ts";
import { chooseReceivers, createKey, grantKey, openOwnKey } from "./teamKey.ts";

type KeyView = Schemas["KeyView"];
const KEY = `/api/v1/teams/{team_id}/key`;
const WRAPS = `/api/v1/teams/{team_id}/key/{version}/wraps`;

const admin = (user_id: string, keys: PublicKeys | null, has_key = false) =>
  adminKey(user_id, user_id === ids.ana ? "Ana" : "Rui", keys, has_key);

test("a team key that is not the one of the listed public key is refused", async () => {
  const { open } = await vaultOf();
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(open) });
  const other = await newKeyPair();
  await assert.rejects(
    openOwnKey(open, ofTeam(ids.team), { ...view, public_key: other.publicKey }),
    /não é a da tua cópia/,
  );
  assert.equal((await openOwnKey(open, ofTeam(ids.team), view)).publicKey, view.public_key);
});

test("a forged pair that is consistent still cannot be granted, because it changed", async () => {
  const { open: vault } = await vaultOf();
  const own = ownKeys(vault);
  const real = await teamKeyFor({ id: ids.ana, ...own });
  const forged = await teamKeyFor({ id: ids.ana, ...own });
  const rui = await newKeyPair();
  const open = {
    ...vault,
    content: {
      ...vault.content,
      trusted: { [ids.team]: await fingerprint(ofTeam(ids.team), real.pair) },
      people: { ...vault.content.people, [ids.rui]: person(rui, true) },
    },
  };
  const view: KeyView = {
    ...forged.view,
    admins: [admin(ids.ana, own, true), admin(ids.rui, rui)],
  };
  const { api, sent } = fakeApi({ [`POST ${WRAPS}`]: {} });
  await assert.rejects(
    grantKey(api, open, ofTeam(ids.team), view, view.admins[1]!),
    /não é a que aceitaste/,
  );
  assert.deepEqual(sent(`POST ${WRAPS}`), []);
});

test("an admin whose listed key changed gets no copy", async () => {
  const { open: vault } = await vaultOf();
  const own = ownKeys(vault);
  const { view } = await teamKeyFor({ id: ids.ana, ...own });
  const known = await newKeyPair();
  const swapped = await newKeyPair();
  const open = {
    ...vault,
    content: {
      ...vault.content,
      people: {
        ...vault.content.people,
        [ids.rui]: person(known, true),
      },
    },
  };
  const listed = admin(ids.rui, swapped);
  const { api, sent } = fakeApi({ [`POST ${WRAPS}`]: {} });
  await assert.rejects(
    grantKey(api, open, ofTeam(ids.team), view, listed),
    /ainda não foi confirmada/,
  );
  assert.deepEqual(sent(`POST ${WRAPS}`), []);
  // The key that was compared gets its copy, sealed to the key of the vault.
  await grantKey(api, open, ofTeam(ids.team), view, admin(ids.rui, known));
  const [body] = sent(`POST ${WRAPS}`) as [Schemas["WrapBody"]];
  const taken = await takeKey(
    known,
    body.sealed,
    { ...ofTeam(ids.team), version: view.version, ...keysOf(view)! },
    ids.rui,
  );
  assert.equal(taken.publicKey, view.public_key);
});

test("a rotation seals only to the own key and to keys that were compared", async () => {
  const { open: vault } = await vaultOf();
  const own = ownKeys(vault);
  const compared = await newKeyPair();
  const uncompared = await newKeyPair();
  const open = {
    ...vault,
    content: {
      ...vault.content,
      people: {
        ...vault.content.people,
        [ids.rui]: person(compared, true),
        [ids.other]: person(uncompared, false),
      },
    },
  };
  const view: KeyView = {
    version: 3,
    public_key: null,
    kem_public_key: null,
    usable: false,
    own_wrap: null,
    holders: [],
    admins: [
      admin(ids.ana, own),
      admin(ids.rui, compared),
      admin(ids.other, uncompared),
      admin("00000000-0000-4000-8000-0000000000f2", null),
    ],
  };
  const { api, sent } = fakeApi({ [`POST ${KEY}`]: {} });
  const made = await createKey(api, open, ofTeam(ids.team), view);
  const [body] = sent(`POST ${KEY}`) as [Schemas["KeyBody"]];
  assert.deepEqual(body.wraps.map((wrap) => wrap.user_id).sort(), [ids.ana, ids.rui].sort());
  assert.deepEqual(
    made.skipped.map((item) => item.user_id),
    [ids.other],
  );
  assert.deepEqual(made.keys, keysOf({ ...body, kem_public_key: body.kem_public_key ?? null }));
  assert.equal(body.version, 4);
});

test("a rotation is refused when the server lists another key for the own account", async () => {
  const { open } = await vaultOf();
  const view: KeyView = {
    version: 1,
    public_key: null,
    kem_public_key: null,
    usable: false,
    own_wrap: null,
    holders: [],
    admins: [admin(ids.ana, await newKeyPair())],
  };
  const { api, sent } = fakeApi({ [`POST ${KEY}`]: {} });
  await assert.rejects(createKey(api, open, ofTeam(ids.team), view), /não é a do teu cofre/);
  assert.deepEqual(sent(`POST ${KEY}`), []);
});

test("an admin of a vault without a list of people trusts nobody by first use", async () => {
  const { open: vault } = await vaultOf();
  const content = { ...vault.content };
  delete content.people;
  const open = { ...vault, content };
  const listed = admin(ids.rui, await newKeyPair());
  const view: KeyView = {
    version: 0,
    public_key: null,
    kem_public_key: null,
    usable: false,
    own_wrap: null,
    holders: [],
    admins: [listed],
  };
  assert.deepEqual(chooseReceivers(open, view).skipped, [listed]);
});

test("a new key skips an admin who has no key of protocol 2, also one that was compared", async () => {
  const { open: vault } = await vaultOf();
  const rui = oldPair(await newKeyPair());
  const people = { ...vault.content.people, [ids.rui]: person(rui, true) };
  const open = { ...vault, content: { ...vault.content, people } };
  const listed = admin(ids.rui, rui);
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(vault) });
  assert.deepEqual(chooseReceivers(open, { ...view, admins: [listed] }).skipped, [listed]);
  const { api, sent } = fakeApi({ [`POST ${WRAPS}`]: {} });
  await assert.rejects(grantKey(api, open, ofTeam(ids.team), view, listed), /tem de abrir o cofre/);
  assert.deepEqual(sent(`POST ${WRAPS}`), []);
  // The key of before still goes to them.
  const old = await teamKeyFor({ id: ids.ana, ...ownKeys(vault) }, 1, oldPair(await newKeyPair()));
  await grantKey(api, open, ofTeam(ids.team), old.view, listed);
  const [body] = sent(`POST ${WRAPS}`) as [Schemas["WrapBody"]];
  assert.equal("kem_ciphertext" in body.sealed, false);
});

test("a vault without the second key creates no team key", async () => {
  const { open } = await vaultOf({ kem_seed: undefined, kem_public_key: undefined });
  const { view } = await teamKeyFor(
    { id: ids.ana, ...ownKeys(open) },
    1,
    oldPair(await newKeyPair()),
  );
  const { api, sent } = fakeApi({ [`POST ${KEY}`]: {} });
  await assert.rejects(createKey(api, open, ofTeam(ids.team), view), /ainda não tem a cifra nova/);
  assert.deepEqual(sent(`POST ${KEY}`), []);
});
