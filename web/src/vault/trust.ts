/** Which keys of users, teams, and sections this vault trusts (protocol 1.1, 7.3; protocol 2, 9; 2.1, 10.2). */

import type { Schemas } from "../api/client.ts";
import { fingerprint, userFingerprint, type KeyOwner } from "../crypto/envelope.ts";
import type { PublicKeys } from "../crypto/primitives.ts";
import { withContent, type Content, type OpenVault, type Person } from "./content.ts";
import { keysOf } from "./keys.ts";

type AdminKey = Schemas["AdminKey"];

/**
 * What the vault knows about the keys that the server lists for an admin.
 * `known` is the only state that allows a team key to be sealed to them.
 */
export type AdminTrust = "self" | "known" | "first-use" | "new" | "changed" | "no-vault";

/** Compare the own keys with the ones that the server lists. It may not know a new second key yet. */
function checkSelf(content: Content, admin: AdminKey): AdminTrust {
  const second = [null, content.kem_public_key ?? null].includes(admin.kem_public_key);
  return admin.public_key === content.public_key && second ? "self" : "changed";
}

function checkPerson(person: Person, admin: AdminKey): AdminTrust {
  const second = person.kem_public_key ?? null;
  if (person.public_key !== admin.public_key || (second && second !== admin.kem_public_key)) {
    return "changed";
  }
  // Whoever compared the first key alone has not seen the second one.
  return person.compared && second === admin.kem_public_key ? "known" : "new";
}

/** Compare the listed keys of an admin with the keys of the vault. */
export function checkAdmin(content: Content, ownId: string, admin: AdminKey): AdminTrust {
  if (!admin.public_key) {
    return "no-vault";
  }
  if (admin.user_id === ownId) {
    return checkSelf(content, admin);
  }
  if (!content.people) {
    // A vault from before 1.1, until it is migrated. Nothing is trusted by first use.
    return "first-use";
  }
  const person = content.people[admin.user_id];
  return person ? checkPerson(person, admin) : "new";
}

/** The fingerprint that two admins compare for the listed keys. */
export async function printOfAdmin(admin: AdminKey): Promise<string> {
  const keys = keysOf(admin);
  return keys ? userFingerprint(admin.user_id, keys) : "";
}

/** Record that the person compared the fingerprint of these keys. They replace keys that changed. */
export function trustAdmin(open: OpenVault, admin: AdminKey): Promise<OpenVault> {
  const { public_key, kem_public_key } = admin;
  if (!public_key) {
    throw new Error("Esta pessoa ainda não tem cofre.");
  }
  const people = {
    ...open.content.people,
    [admin.user_id]: { public_key, kem_public_key, compared: true },
  };
  return withContent(open, { people });
}

/** What this vault remembers about a key. `changed` needs an answer of the person. */
export interface KeyPrint {
  trust: "new" | "known" | "changed";
  fingerprint: string;
}

/** Return the fingerprint that this person accepted for a team or a section. */
export const acceptedPrint = (content: Content, owner: KeyOwner): string | undefined =>
  owner.sectionId === null
    ? content.trusted[owner.teamId]
    : content.trusted_sections?.[owner.sectionId];

/** Tell whether a key of protocol 1 is a step back. A section never had one. */
const hadSecond = (content: Content, owner: KeyOwner): boolean =>
  owner.sectionId !== null || Boolean(content.kem_teams?.includes(owner.teamId));

/** Compare the keys of a team or a section with the ones that this person accepted. */
export async function checkOwner(
  { content }: OpenVault,
  owner: KeyOwner,
  keys: PublicKeys,
): Promise<KeyPrint> {
  if (keys.kemPublicKey === null && hadSecond(content, owner)) {
    throw new Error(
      "O servidor mostra uma chave mais fraca do que a que já aceitaste. Não a uses, e avisa quem administra a equipa.",
    );
  }
  const print = await fingerprint(owner, keys);
  const known = acceptedPrint(content, owner);
  const trust = known === undefined ? "new" : known === print ? "known" : "changed";
  return { trust, fingerprint: print };
}

/** The part of the content that records the accepted keys of a team or a section. */
export async function withOwner(
  content: Content,
  owner: KeyOwner,
  keys: PublicKeys,
): Promise<Partial<Content>> {
  const { teamId, sectionId } = owner;
  const print = await fingerprint(owner, keys);
  if (sectionId !== null) {
    return { trusted_sections: { ...content.trusted_sections, [sectionId]: print } };
  }
  const teams = new Set(content.kem_teams);
  if (keys.kemPublicKey !== null) {
    teams.add(teamId);
  }
  return { trusted: { ...content.trusted, [teamId]: print }, kem_teams: [...teams] };
}

/** An edit of the vault that records the accepted keys of a team or a section. */
export function rememberKey(owner: KeyOwner, keys: PublicKeys) {
  return async (open: OpenVault): Promise<OpenVault> =>
    withContent(open, await withOwner(open.content, owner, keys));
}
