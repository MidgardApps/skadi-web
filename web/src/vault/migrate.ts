/** Give a vault from before protocol 1.1 its list of people, once (spec section 4). */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { ofTeam, takeKey } from "../crypto/envelope.ts";
import type { PublicKeys } from "../crypto/primitives.ts";
import { ownKeys, withContent, type OpenVault, type Person } from "./content.ts";
import { keysOf } from "./keys.ts";
import { withOwner } from "./trust.ts";

interface Membership {
  id: string;
  role: string;
}

type KeyView = Schemas["KeyView"];

/** Add the admins of a team that have a key, not compared. The first key seen for a person stays. */
function addAdmins(people: Record<string, Person>, key: KeyView): void {
  for (const admin of key.admins) {
    if (admin.has_key && admin.public_key && !(admin.user_id in people)) {
      people[admin.user_id] = {
        public_key: admin.public_key,
        kem_public_key: admin.kem_public_key,
        compared: false,
      };
    }
  }
}

/** The public keys of the team key that the own copy opens, or nothing when the copy fails the check. */
async function ownTeamKeys(
  open: OpenVault,
  teamId: string,
  key: KeyView,
): Promise<PublicKeys | null> {
  const listed = keysOf(key);
  if (!listed || !key.own_wrap) {
    return null;
  }
  const team = { ...ofTeam(teamId), version: key.version, ...listed };
  return takeKey(ownKeys(open), key.own_wrap, team, open.document.user_id).catch(() => null);
}

/**
 * Read the key of every team where this account is an admin, and add the admins with a key as
 * not compared. A failed request throws, and nothing is written. Afterwards no key is trusted by first use.
 */
export async function addPeople(
  api: Api,
  open: OpenVault,
  teams: readonly Membership[],
): Promise<OpenVault> {
  if (open.content.people) {
    return open;
  }
  const own = {
    public_key: open.content.public_key,
    kem_public_key: open.content.kem_public_key ?? null,
    compared: true,
  };
  const people: Record<string, Person> = { [open.document.user_id]: own };
  let content = open.content;
  for (const team of teams.filter((item) => item.role === "admin")) {
    const params = { path: { team_id: team.id } };
    const key = await ask(api.GET("/api/v1/teams/{team_id}/key", { params }));
    addAdmins(people, key);
    const keys =
      content.trusted[team.id] === undefined ? await ownTeamKeys(open, team.id, key) : null;
    if (keys) {
      content = { ...content, ...(await withOwner(content, ofTeam(team.id), keys)) };
    }
  }
  return withContent(open, { ...content, people });
}
