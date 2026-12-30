/** Create, share, and use the key of a team on the device of an admin. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { giveTeamKey, KeyMismatch, newKeyPair, takeTeamKey } from "../crypto/envelope.ts";
import type { KeyPair, PublicKeys } from "../crypto/primitives.ts";
import { ownKeys, type OpenVault } from "./content.ts";
import { keysOf } from "./keys.ts";
import { checkAdmin, checkTeam } from "./trust.ts";

type KeyView = Schemas["KeyView"];
type AdminKey = Schemas["AdminKey"];

/** Open the own copy of the team key. */
export async function openTeamKey(open: OpenVault, teamId: string, key: KeyView): Promise<KeyPair> {
  const listed = keysOf(key);
  if (!listed || !key.own_wrap) {
    throw new Error(
      "Não tens a chave da equipa. Pede a outro administrador que te dê acesso, na página da equipa.",
    );
  }
  const team = { id: teamId, version: key.version, ...listed };
  return takeTeamKey(ownKeys(open), key.own_wrap, team, open.document.user_id).catch(
    (error: unknown) => {
      throw new Error(
        error instanceof KeyMismatch
          ? "A chave que o servidor mostra para a equipa não é a da tua cópia. Não a uses, e avisa os outros administradores."
          : "A tua cópia da chave não abre com este cofre. Pede a outro administrador que te dê acesso outra vez.",
      );
    },
  );
}

/** Open the current key and refuse to go on with a key that is not the one that was accepted. */
export async function openKnownTeamKey(
  open: OpenVault,
  teamId: string,
  key: KeyView,
): Promise<KeyPair> {
  const pair = await openTeamKey(open, teamId, key);
  if ((await checkTeam(open, teamId, pair)).trust === "changed") {
    throw new Error(
      "A chave da equipa não é a que aceitaste. Confirma a impressão com outro administrador, na página da equipa, antes de continuares.",
    );
  }
  return pair;
}

type Receiver = PublicKeys & { id: string };

/** The admins that get a copy of a new key, and those that do not. */
export interface Receivers {
  receivers: Receiver[];
  /** Nobody compared their keys, or they have none of protocol 2 yet. */
  skipped: AdminKey[];
}

/** Whether an admin has to open the vault once before a copy of this key can go to them. */
export const isBehindKey = (admin: AdminKey, team: { kem_public_key: string | null }): boolean =>
  team.kem_public_key !== null && admin.kem_public_key === null;

/** Choose who gets a copy. The own copy goes to the own key of the vault, others only after a comparison. */
export function chooseReceivers(open: OpenVault, key: KeyView): Receivers {
  const ownId = open.document.user_id;
  const receivers: Receiver[] = [{ id: ownId, ...ownKeys(open) }];
  const skipped: AdminKey[] = [];
  const own = key.admins.find((admin) => admin.user_id === ownId);
  if (own && checkAdmin(open.content, ownId, own) === "changed") {
    throw new Error(
      "O servidor mostra para ti uma chave que não é a do teu cofre. Não é seguro criar uma chave da equipa.",
    );
  }
  for (const admin of key.admins.filter((item) => item !== own)) {
    const state = checkAdmin(open.content, ownId, admin);
    const keys = keysOf(admin);
    if (state === "known" && keys?.kemPublicKey) {
      receivers.push({ id: admin.user_id, ...keys });
    } else if (state !== "no-vault") {
      skipped.push(admin);
    }
  }
  return { receivers, skipped };
}

/** What a new key leaves behind: its public keys, and who did not get a copy. */
export interface Created {
  keys: PublicKeys;
  skipped: AdminKey[];
}

/** Create the next version, with a copy for the own key and for every admin whose key was compared. */
export async function createTeamKey(
  api: Api,
  open: OpenVault,
  teamId: string,
  key: KeyView,
): Promise<Created> {
  if (ownKeys(open).kemSeed === null) {
    throw new Error("O teu cofre ainda não tem a cifra nova. Fecha-o, abre-o outra vez, e repete.");
  }
  const { receivers, skipped } = chooseReceivers(open, key);
  const pair = await newKeyPair();
  const version = key.version + 1;
  const wraps = await Promise.all(
    receivers.map(async (receiver) => ({
      user_id: receiver.id,
      sealed: await giveTeamKey(pair, receiver, teamId, version),
    })),
  );
  const body = {
    version,
    public_key: pair.publicKey,
    kem_public_key: pair.kemPublicKey,
    wraps,
  };
  await ask(
    api.POST("/api/v1/teams/{team_id}/key", { params: { path: { team_id: teamId } }, body }),
  );
  const { publicKey, kemPublicKey } = pair;
  return { keys: { publicKey, kemPublicKey }, skipped };
}

/** Seal the current key to another admin whose key this vault trusts. */
export async function grantTeamKey(
  api: Api,
  open: OpenVault,
  teamId: string,
  key: KeyView,
  admin: AdminKey,
): Promise<void> {
  const keys = keysOf(admin);
  if (checkAdmin(open.content, open.document.user_id, admin) !== "known" || !keys) {
    throw new Error(
      "A chave desta pessoa ainda não foi confirmada. Compara a impressão com ela, e só depois dá acesso.",
    );
  }
  if (isBehindKey(admin, key)) {
    throw new Error("Esta pessoa tem de abrir o cofre uma vez antes de receber acesso.");
  }
  const pair = await openKnownTeamKey(open, teamId, key);
  const sealed = await giveTeamKey(pair, { id: admin.user_id, ...keys }, teamId, key.version);
  await ask(
    api.POST("/api/v1/teams/{team_id}/key/{version}/wraps", {
      params: { path: { team_id: teamId, version: key.version } },
      body: { user_id: admin.user_id, sealed },
    }),
  );
}
