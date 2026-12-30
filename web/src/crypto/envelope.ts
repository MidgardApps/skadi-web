/** Team keys and the envelopes that only a team can open. */

import type { components } from "../api/schema.d.ts";
import {
  canonical,
  concat,
  context,
  fromBase64,
  instant,
  prefix,
  text,
  toBase64,
  utf8,
  type Bytes,
} from "./bytes.ts";
import {
  holds,
  kemPairOf,
  newKeyPair,
  publicKeyOf,
  seal,
  SEED_BYTES,
  sha256,
  unseal,
  type Bound,
  type KeyPair,
  type PublicKeys,
  type Sealed,
} from "./primitives.ts";
import type { FieldName, Profile } from "./vault.ts";

const FIELD_MAX_CHARS = 500;

export type Envelope = components["schemas"]["EnvelopeBody"];
type Address = Omit<Envelope, "sealed">;

const PADDING = 1024;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function teamKeyContext(teamId: string, version: number, adminId: string): Bound {
  return (protocol) => context(`skadi/team-key/${protocol}`, teamId, version, adminId);
}

/** Seal the private team key to one admin. A copy has the protocol of the key, and never a weaker one. */
export async function giveTeamKey(
  pair: KeyPair,
  admin: PublicKeys & { id: string },
  teamId: string,
  version: number,
): Promise<Sealed> {
  const about = teamKeyContext(teamId, version, admin.id);
  const curve = fromBase64(pair.privateKey);
  if (pair.kemSeed === null) {
    return seal({ publicKey: admin.publicKey, kemPublicKey: null }, curve, about);
  }
  if (admin.kemPublicKey === null) {
    throw new Error("the admin has no key of protocol 2");
  }
  return seal(admin, concat(fromBase64(pair.kemSeed), curve), about);
}

const NO_KEM_PAIR = { kemSeed: null, kemPublicKey: null };

/** The server lists a public key for a team key that its private key does not have. */
export class KeyMismatch extends Error {}

/** Open the own copy of the private team key, and refuse one that does not belong to the listed public key. */
export async function takeTeamKey(
  own: KeyPair,
  wrap: Sealed,
  team: PublicKeys & { id: string; version: number },
  adminId: string,
): Promise<KeyPair> {
  const opened = await unseal(own, wrap, teamKeyContext(team.id, team.version, adminId));
  const seedBytes = wrap.kem_ciphertext ? SEED_BYTES : 0;
  const privateKey = toBase64(opened.slice(seedBytes));
  const kem = seedBytes ? kemPairOf(opened.slice(0, seedBytes)) : NO_KEM_PAIR;
  if (kem.kemPublicKey !== team.kemPublicKey || !(await holds(privateKey, team.publicKey))) {
    throw new KeyMismatch("the team key does not match the public key that the server lists");
  }
  // The public keys are the derived ones, never the copy of the server.
  return { publicKey: await publicKeyOf(privateKey), privateKey, ...kem };
}

export { newKeyPair };

function printOf(digest: Bytes): string {
  let bits = "";
  for (const byte of digest.slice(0, 10)) {
    bits += byte.toString(2).padStart(8, "0");
  }
  const letters = (bits.match(/.{5}/g) ?? []).map((group) => BASE32[Number.parseInt(group, 2)]);
  return (letters.join("").match(/.{4}/g) ?? []).join(" ");
}

async function printOfKeys(owner: "team" | "user", id: string, keys: PublicKeys): Promise<string> {
  const { publicKey, kemPublicKey } = keys;
  const head = prefix(`skadi/${owner}-public/${kemPublicKey === null ? 1 : 2}`, id);
  // It covers both keys, so nobody can swap one of them without a sign.
  return printOf(await sha256(concat(head, fromBase64(publicKey), fromBase64(kemPublicKey ?? ""))));
}

/** Return the text that athletes and admins compare. */
export const fingerprint = (teamId: string, keys: PublicKeys): Promise<string> =>
  printOfKeys("team", teamId, keys);

/** Return the text that two admins compare to confirm the keys of one of them (protocol 1.1). */
export const userFingerprint = (userId: string, keys: PublicKeys): Promise<string> =>
  printOfKeys("user", userId, keys);

/** What the caller asked for. An envelope for anything else is refused without a try. */
export interface Expected {
  teamId: string;
  teamKeyVersion: number;
  raceId: string;
  athleteId: string;
  /** The distance of the enrollment, or the race when it has none. */
  distanceId: string;
  /** The time of this device, in milliseconds. */
  now: number;
}

/** Check the address of an envelope against what was asked, and that it has not ended (protocol 7.7). */
export function checkAddress(envelope: Envelope, expected: Expected): boolean {
  const ends = Date.parse(envelope.expires_at);
  const matches: [unknown, unknown][] = [
    [envelope.team_id, expected.teamId],
    [envelope.team_key_version, expected.teamKeyVersion],
    [envelope.race_id, expected.raceId],
    [envelope.athlete_id, expected.athleteId],
    [envelope.distance_id, expected.distanceId],
  ];
  return matches.every(([found, wanted]) => found === wanted) && ends > expected.now;
}

function envelopeContext(address: Address): Bound {
  return (protocol) =>
    context(
      `skadi/envelope/${protocol}`,
      address.team_id,
      address.team_key_version,
      address.race_id,
      address.distance_id,
      address.athlete_id,
      address.id,
      [...address.fields].sort().join(","),
      instant(address.expires_at),
    );
}

/** Write the plaintext of an envelope or a refund. The spaces hide the length of the values. */
export function padded(fields: Readonly<Record<string, string>>): Bytes {
  const body = utf8(canonical({ fields: { ...fields } }));
  const spaces = (PADDING - (body.length % PADDING)) % PADDING;
  return concat(body, utf8(" ".repeat(spaces)));
}

/** Encrypt some fields of a profile for one team, race, and time. */
export async function sealEnvelope(
  team: PublicKeys,
  address: Omit<Address, "fields"> & { fields: FieldName[] },
  profile: Profile,
): Promise<Envelope> {
  const missing = address.fields.filter((name) => typeof profile[name] !== "string");
  if (missing.length > 0) {
    throw new Error(`the profile has no value for ${missing.join(", ")}`);
  }
  const chosen: Profile = Object.fromEntries(address.fields.map((name) => [name, profile[name]]));
  const full = {
    ...address,
    fields: [...address.fields].sort(),
    expires_at: instant(address.expires_at),
  };
  const plain = padded(chosen as Readonly<Record<string, string>>);
  return { ...full, sealed: await seal(team, plain, envelopeContext(full)) };
}

/** Keep the fields that the envelope names, and only when they are short text. */
function checked(value: unknown, names: readonly string[]): Profile {
  const given = (value as { fields?: unknown } | null)?.fields;
  if (given === null || typeof given !== "object") {
    throw new Error("the envelope holds no fields");
  }
  const found = given as Record<string, unknown>;
  const entries = names.map((name) => [name, found[name]] as const);
  if (entries.some(([, item]) => typeof item !== "string" || item.length > FIELD_MAX_CHARS)) {
    throw new Error("the envelope holds a value that is not text of a sane size");
  }
  return Object.fromEntries(entries) as Profile;
}

/** Open an envelope with the private team key. */
export async function openEnvelope(teamKey: KeyPair, envelope: Envelope): Promise<Profile> {
  const opened = await unseal(teamKey, envelope.sealed, envelopeContext(envelope));
  return checked(JSON.parse(text(opened)), envelope.fields);
}
