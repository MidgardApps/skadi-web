/** Create, share, and use the key of a team or of a section on the device of an admin. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { giveKey, KeyMismatch, newKeyPair, takeKey, type KeyOwner } from "../crypto/envelope.ts";
import type { KeyPair, PublicKeys } from "../crypto/primitives.ts";
import { ownKeys, type OpenVault } from "./content.ts";
import { keysOf } from "./keys.ts";
import { checkAdmin, checkOwner } from "./trust.ts";

type KeyView = Schemas["KeyView"];
type AdminKey = Schemas["AdminKey"];

/** How texts for people name the owner of a key. */
export const ownerName = ({ sectionId }: KeyOwner): string =>
  sectionId === null ? "da equipa" : "da secção";

/** Read the key of a team or a section, as the server lists it. */
export function readView(api: Api, { teamId, sectionId }: KeyOwner): Promise<KeyView> {
  const path = { team_id: teamId };
  return ask(
    sectionId === null
      ? api.GET("/api/v1/teams/{team_id}/key", { params: { path } })
      : api.GET("/api/v1/teams/{team_id}/sections/{section_id}/key", {
          params: { path: { ...path, section_id: sectionId } },
        }),
  );
}

/** Open the own copy of the key. */
export async function openOwnKey(open: OpenVault, owner: KeyOwner, key: KeyView): Promise<KeyPair> {
  const listed = keysOf(key);
  if (!listed || !key.own_wrap) {
    throw new Error(
      `Não tens a chave ${ownerName(owner)}. Pede a outro administrador que te dê acesso, na página onde ela está.`,
    );
  }
  const known = { ...owner, version: key.version, ...listed };
  return takeKey(ownKeys(open), key.own_wrap, known, open.document.user_id).catch(
    (error: unknown) => {
      throw new Error(
        error instanceof KeyMismatch
          ? `A chave ${ownerName(owner)} que o servidor mostra não é a da tua cópia. Não a uses, e avisa os outros administradores.`
          : "A tua cópia da chave não abre com este cofre. Pede a outro administrador que te dê acesso outra vez.",
      );
    },
  );
}

/** Open the current key and refuse to go on with a key that is not the one that was accepted. */
export async function openKnownKey(
  open: OpenVault,
  owner: KeyOwner,
  key: KeyView,
): Promise<KeyPair> {
  const pair = await openOwnKey(open, owner, key);
  if ((await checkOwner(open, owner, pair)).trust === "changed") {
    throw new Error(
      `A chave ${ownerName(owner)} não é a que aceitaste. Confirma a impressão com outro administrador, na página onde ela está, antes de continuares.`,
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
export const isBehindKey = (admin: AdminKey, key: { kem_public_key: string | null }): boolean =>
  key.kem_public_key !== null && admin.kem_public_key === null;

/** Choose who gets a copy. The own copy goes to the own key of the vault, others only after a comparison. */
export function chooseReceivers(open: OpenVault, key: KeyView): Receivers {
  const ownId = open.document.user_id;
  const receivers: Receiver[] = [{ id: ownId, ...ownKeys(open) }];
  const skipped: AdminKey[] = [];
  const own = key.admins.find((admin) => admin.user_id === ownId);
  if (own && checkAdmin(open.content, ownId, own) === "changed") {
    throw new Error(
      "O servidor mostra para ti uma chave que não é a do teu cofre. Não é seguro criar uma chave.",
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

function sendNew(
  api: Api,
  { teamId, sectionId }: KeyOwner,
  body: Schemas["SectionKeyBody"],
): Promise<unknown> {
  const path = { team_id: teamId };
  return ask(
    sectionId === null
      ? api.POST("/api/v1/teams/{team_id}/key", { params: { path }, body })
      : api.POST("/api/v1/teams/{team_id}/sections/{section_id}/key", {
          params: { path: { ...path, section_id: sectionId } },
          body,
        }),
  );
}

/** Create the next version, with a copy for the own key and for every admin whose key was compared. */
export async function createKey(
  api: Api,
  open: OpenVault,
  owner: KeyOwner,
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
      sealed: await giveKey(pair, receiver, owner, version),
    })),
  );
  const { publicKey, kemPublicKey } = pair;
  await sendNew(api, owner, {
    version,
    public_key: publicKey,
    kem_public_key: kemPublicKey,
    wraps,
  });
  return { keys: { publicKey, kemPublicKey }, skipped };
}

function sendCopy(
  api: Api,
  { teamId, sectionId }: KeyOwner,
  version: number,
  body: Schemas["WrapBody"],
): Promise<unknown> {
  const path = { team_id: teamId, version };
  return ask(
    sectionId === null
      ? api.POST("/api/v1/teams/{team_id}/key/{version}/wraps", { params: { path }, body })
      : api.POST("/api/v1/teams/{team_id}/sections/{section_id}/key/{version}/wraps", {
          params: { path: { ...path, section_id: sectionId } },
          body,
        }),
  );
}

/** Seal the current key to another admin whose key this vault trusts. */
export async function grantKey(
  api: Api,
  open: OpenVault,
  owner: KeyOwner,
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
  const pair = await openKnownKey(open, owner, key);
  const sealed = await giveKey(pair, { id: admin.user_id, ...keys }, owner, key.version);
  await sendCopy(api, owner, key.version, { user_id: admin.user_id, sealed });
}
