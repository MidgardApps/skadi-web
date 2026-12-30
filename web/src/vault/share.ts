/** Share some fields for one race: check the key of the team or the section, seal, and send. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { sealEnvelope, type KeyOwner } from "../crypto/envelope.ts";
import type { PublicKeys } from "../crypto/primitives.ts";
import type { FieldName } from "../crypto/vault.ts";
import type { OpenVault } from "./content.ts";
import { keysOf } from "./keys.ts";
import { checkOwner, type KeyPrint } from "./trust.ts";

const HOUR = 3_600_000;
const ANSWER_HOURS = 72;
const LONGEST = 30 * 24 * HOUR;
// The clock of a phone can be a little ahead of the server.
const MARGIN = 5 * 60_000;

/** Return the end of a share on sign-up: the deadline plus 72 hours, at most 30 days. */
export function signupExpiry(deadline: string | null, now = Date.now()): Date {
  const planned = deadline ? Date.parse(deadline) + ANSWER_HOURS * HOUR : 0;
  return new Date(Math.min(Math.max(now + ANSWER_HOURS * HOUR, planned), now + LONGEST) - MARGIN);
}

/** Return the end of a single answer. */
export function answerExpiry(hours: number, now = Date.now()): Date {
  return new Date(now + hours * HOUR - MARGIN);
}

/** A key with the state of the athlete's trust in it. */
export interface KeyTrust extends PublicKeys, KeyPrint {
  owner: KeyOwner;
  version: number;
  /** The names of everybody who can hold the key. */
  holders: string[];
}

/** Compare the key of a team or a section with the one the athlete accepted. */
export async function readKey(
  open: OpenVault,
  owner: KeyOwner,
  key: Schemas["KeyView"],
): Promise<KeyTrust | null> {
  const keys = keysOf(key);
  if (!key.usable || !keys) {
    return null;
  }
  const holders = key.holders.map((holder) => holder.alias);
  const print = await checkOwner(open, owner, keys);
  return { owner, version: key.version, holders, ...keys, ...print };
}

/** What an envelope is for. */
export interface Target {
  raceId: string;
  /** Empty while the race has no distances. */
  distanceId: string | null;
  fields: FieldName[];
  expires: Date;
}

/** Seal the fields and send the envelope. */
export async function share(
  api: Api,
  open: OpenVault,
  key: KeyTrust,
  target: Target,
): Promise<void> {
  const { teamId, sectionId } = key.owner;
  const envelope = await sealEnvelope(
    key,
    {
      id: crypto.randomUUID(),
      team_id: teamId,
      // The API of a team without such keys never sees the member.
      ...(sectionId === null ? {} : { section_id: sectionId }),
      team_key_version: key.version,
      race_id: target.raceId,
      distance_id: target.distanceId ?? target.raceId,
      athlete_id: open.document.user_id,
      fields: target.fields,
      expires_at: target.expires.toISOString(),
    },
    open.content.profile,
  );
  await ask(api.POST("/api/v1/me/envelopes", { body: envelope }));
}
