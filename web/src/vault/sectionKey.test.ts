/** The key of a section: made, given, trusted, and used next to the one of the team. */

import assert from "node:assert/strict";
import test from "node:test";

import type { Schemas } from "../api/client.ts";
import { fingerprint, newKeyPair, takeKey, type Envelope } from "../crypto/envelope.ts";
import { enrollment, ids, inDays } from "../test/data.ts";
import { fakeApi } from "../test/fakeApi.ts";
import { adminKey, oldPair, person, teamKeyFor, vaultOf } from "../test/people.ts";
import { ownKeys } from "./content.ts";
import { keysOf } from "./keys.ts";
import { openShared } from "./openShared.ts";
import { readKey, share } from "./share.ts";
import { createKey, grantKey, openKnownKey, readView } from "./teamKey.ts";
import { checkOwner, rememberKey } from "./trust.ts";

const owner = { teamId: ids.team, sectionId: ids.long };
const KEY = "/api/v1/teams/{team_id}/sections/{section_id}/key";
const none: Schemas["KeyView"] = {
  version: 2,
  public_key: null,
  kem_public_key: null,
  usable: false,
  own_wrap: null,
  holders: [],
  admins: [],
};

test("a new key of a section goes to the admins that were compared, bound to the section", async () => {
  const rui = await newKeyPair();
  const { open } = await vaultOf({ people: { [ids.rui]: person(rui, true) } });
  const view = { ...none, admins: [adminKey(ids.rui, "Rui", rui)] };
  const { api, sent } = fakeApi({ [`POST ${KEY}`]: {} });
  const { keys } = await createKey(api, open, owner, view);
  const [body] = sent(`POST ${KEY}`) as Schemas["SectionKeyBody"][];
  assert.equal(body!.version, 3);
  assert.equal(body!.kem_public_key, keys.kemPublicKey);
  assert.deepEqual(
    body!.wraps.map((wrap) => wrap.user_id),
    [ids.ana, ids.rui],
  );
  const listed = { ...owner, version: 3, ...keys };
  const taken = await takeKey(rui, body!.wraps[1]!.sealed, listed, ids.rui);
  assert.equal(taken.publicKey, keys.publicKey);
  await assert.rejects(
    takeKey(rui, body!.wraps[1]!.sealed, { ...listed, sectionId: null }, ids.rui),
  );
});

test("a copy for another admin goes to the address of the section", async () => {
  const rui = await newKeyPair();
  const { open } = await vaultOf({ people: { [ids.rui]: person(rui, true) } });
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(open) }, 1, undefined, owner);
  const { api, sent } = fakeApi({ [`POST ${KEY}/{version}/wraps`]: undefined });
  await grantKey(api, open, owner, view, adminKey(ids.rui, "Rui", rui));
  const [body] = sent(`POST ${KEY}/{version}/wraps`) as Schemas["WrapBody"][];
  const listed = { ...owner, version: 1, ...keysOf(view)! };
  assert.equal((await takeKey(rui, body!.sealed, listed, ids.rui)).publicKey, view.public_key);
});

test("the vault keeps what it trusts for a section apart from the team", async () => {
  const { open } = await vaultOf();
  const keys = await newKeyPair();
  assert.equal((await checkOwner(open, owner, keys)).trust, "new");
  const next = await rememberKey(owner, keys)(open);
  assert.deepEqual(next.content.trusted, {});
  assert.deepEqual(next.content.trusted_sections, { [ids.long]: await fingerprint(owner, keys) });
  assert.equal((await checkOwner(next, owner, keys)).trust, "known");
  assert.equal((await checkOwner(next, owner, await newKeyPair())).trust, "changed");
  const other = { ...owner, sectionId: ids.short };
  assert.equal((await checkOwner(next, other, keys)).trust, "new");
  // A section never had a weaker key, so it is refused also on first use.
  await assert.rejects(checkOwner(open, owner, oldPair(keys)), /mais fraca/);
});

test("without a copy, or with another key than the accepted one, nothing opens", async () => {
  const { open } = await vaultOf({ trusted_sections: { [ids.long]: "AAAA BBBB CCCC DDDD" } });
  await assert.rejects(openKnownKey(open, owner, none), /Não tens a chave da secção/);
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(open) }, 1, undefined, owner);
  await assert.rejects(openKnownKey(open, owner, view), /da secção não é a que aceitaste/);
});

test("data shared for a section opens with its key, and not as data of the team", async () => {
  const { open } = await vaultOf();
  const { view } = await teamKeyFor({ id: ids.ana, ...ownKeys(open) }, 4, undefined, owner);
  const TEAM = "/api/v1/teams/{team_id}/envelopes/open";
  let held: Envelope[] = [];
  const { api, sent } = fakeApi({
    [`GET ${KEY}`]: view,
    "GET /api/v1/teams/{team_id}/key": view,
    "POST /api/v1/me/envelopes": undefined,
    [`POST ${TEAM}`]: () => held,
  });
  assert.equal(await readView(api, owner), view);
  const trusted = await readKey(open, owner, view);
  assert.deepEqual(trusted!.holders, ["Ana"]);
  const target = {
    raceId: ids.race,
    distanceId: enrollment.distance_id,
    fields: ["full_name" as const],
    expires: new Date(inDays(1)),
  };
  await share(api, open, trusted!, target);
  const [envelope] = sent("POST /api/v1/me/envelopes") as Envelope[];
  assert.equal(envelope!.section_id, ids.long);
  assert.equal(envelope!.team_key_version, 4);
  held = [envelope!];
  const run = async () => openShared(api, open, owner, ids.race, [enrollment]);
  assert.deepEqual((await run()).failed, []);
  // The server passes it off as data for the whole team, or for another section.
  for (const section_id of [null, ids.short]) {
    held = [{ ...envelope!, section_id }];
    assert.deepEqual((await run()).rows, []);
  }
  assert.equal(await readKey(open, owner, none), null);
});
