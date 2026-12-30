/** Which keys of users and teams this vault trusts (protocol 1.1, section 7.3, and protocol 2, section 9). */

import type { Schemas } from "../api/client.ts";
import { fingerprint, userFingerprint } from "../crypto/envelope.ts";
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

/** What this vault remembers about the key of a team. `changed` needs an answer of the person. */
export interface TeamPrint {
  trust: "new" | "known" | "changed";
  fingerprint: string;
}

/** Compare the keys of a team with the ones that this person accepted. */
export async function checkTeam(
  { content }: OpenVault,
  teamId: string,
  keys: PublicKeys,
): Promise<TeamPrint> {
  if (keys.kemPublicKey === null && content.kem_teams?.includes(teamId)) {
    throw new Error(
      "O servidor mostra para a equipa uma chave mais fraca do que a que já aceitaste. Não a uses, e avisa quem administra a equipa.",
    );
  }
  const print = await fingerprint(teamId, keys);
  const known = content.trusted[teamId];
  const trust = known === undefined ? "new" : known === print ? "known" : "changed";
  return { trust, fingerprint: print };
}

/** The part of the content that records the accepted keys of a team. */
export async function withTeam(
  content: Content,
  teamId: string,
  keys: PublicKeys,
): Promise<Pick<Content, "trusted" | "kem_teams">> {
  const teams = new Set(content.kem_teams);
  if (keys.kemPublicKey !== null) {
    teams.add(teamId);
  }
  return {
    trusted: { ...content.trusted, [teamId]: await fingerprint(teamId, keys) },
    kem_teams: [...teams],
  };
}

/** An edit of the vault that records the accepted keys of a team. */
export function rememberTeam(teamId: string, keys: PublicKeys) {
  return async (open: OpenVault): Promise<OpenVault> =>
    withContent(open, await withTeam(open.content, teamId, keys));
}
