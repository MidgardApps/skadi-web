/** Open what athletes shared, on the device of an admin. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { checkAddress, openEnvelope, type Envelope, type KeyOwner } from "../crypto/envelope.ts";
import type { KeyPair } from "../crypto/primitives.ts";
import type { OpenRow } from "../enrollments.ts";
import type { OpenVault } from "./content.ts";
import { openKnownKey, readView } from "./teamKey.ts";

type Enrollment = Schemas["EnrollmentView"];

/** What could be read, and whose data could not. */
export interface Opened {
  rows: OpenRow[];
  failed: string[];
}

/** What was asked for, so that an envelope for anything else is not opened. */
interface Ask extends KeyOwner {
  keyVersion: number;
  raceId: string;
  now: number;
}

async function openOne(
  key: KeyPair,
  found: Envelope[],
  row: Enrollment,
  asked: Ask,
): Promise<Opened> {
  // Each envelope counts once, and the one of this athlete has to be the only one.
  const [envelope, ...others] = found.filter((item) => item.athlete_id === row.user_id);
  const expected = {
    ...asked,
    athleteId: row.user_id,
    distanceId: row.distance_id ?? asked.raceId,
  };
  if (!envelope || others.length > 0 || !checkAddress(envelope, expected)) {
    return { rows: [], failed: [row.alias] };
  }
  try {
    return { rows: [{ row, profile: await openEnvelope(key, envelope) }], failed: [] };
  } catch {
    // The envelope was changed, or it was sealed for another key. The page names the athlete.
    return { rows: [], failed: [row.alias] };
  }
}

/** Fetch the envelopes of some enrollments of a race, and decrypt them. */
export async function openShared(
  api: Api,
  open: OpenVault,
  owner: KeyOwner,
  raceId: string,
  rows: readonly Enrollment[],
  now = Date.now(),
): Promise<Opened> {
  const params = { path: { team_id: owner.teamId } };
  const view = await readView(api, owner);
  const key = await openKnownKey(open, owner, view);
  const body = { enrollment_ids: rows.map((row) => row.id) };
  const envelopes = await ask(api.POST("/api/v1/teams/{team_id}/envelopes/open", { params, body }));
  const asked = { ...owner, keyVersion: view.version, raceId, now };
  // An id that the answer repeats cannot be trusted for either of its envelopes.
  const once = envelopes.filter((item) => envelopes.filter((o) => o.id === item.id).length === 1);
  const opened = await Promise.all(rows.map((row) => openOne(key, once, row, asked)));
  return {
    rows: opened.flatMap((item) => item.rows),
    failed: opened.flatMap((item) => item.failed),
  };
}
