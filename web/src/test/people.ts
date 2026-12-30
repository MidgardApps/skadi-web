/** Vaults and team keys for tests. */

import { giveKey, newKeyPair, ofTeam, type KeyOwner } from "../crypto/envelope.ts";
import type { CurvePair, KeyPair, PublicKeys } from "../crypto/primitives.ts";
import type { Schemas } from "../api/client.ts";
import type { FieldName, Profile } from "../crypto/vault.ts";
import {
  createVault,
  withContent,
  type Content,
  type OpenVault,
  type Person,
} from "../vault/content.ts";
import { filled } from "../vault/fields.ts";
import { Reply, type Routes } from "./app.tsx";
import { ids, inDays } from "./data.ts";

export const PHRASE = "cinco palavras bem soltas";

export const PROFILE: Profile = {
  full_name: "Ana Exemplo da Silva",
  birth_date: "1990-02-28",
  gender: "F",
  nationality: "PT",
  id_document: "00000000 0 ZZ0",
  tax_number: "123456789",
  phone: "+351900000000",
  emergency_contact: "Rui 900000001",
  shirt_size: "S",
};

/** The keys of somebody who still has only protocol 1. */
export const oldPair = ({ publicKey, privateKey }: CurvePair): KeyPair => ({
  publicKey,
  privateKey,
  kemPublicKey: null,
  kemSeed: null,
});

/** What a vault remembers about somebody. */
export const person = (keys: PublicKeys, compared: boolean): Person => ({
  public_key: keys.publicKey,
  kem_public_key: keys.kemPublicKey,
  compared,
});

/** How the server lists an admin. Without keys the admin has no vault. */
export const adminKey = (
  user_id: string,
  alias: string,
  keys: PublicKeys | null,
  has_key = false,
): Schemas["AdminKey"] => ({
  user_id,
  alias,
  public_key: keys?.publicKey ?? null,
  kem_public_key: keys?.kemPublicKey ?? null,
  has_key,
});

/** Create a vault with data, and what the server holds of it. */
export async function vaultOf(change: Partial<Content> = {}, userId: string = ids.ana) {
  const open = await withContent(await createVault(userId, PHRASE), {
    profile: PROFILE,
    ...change,
  });
  return { open, server: serverVault(open) };
}

/** Return the vault as the server shows it. */
export function serverVault(open: OpenVault, backup = true): Schemas["VaultView"] {
  return {
    revision: open.document.revision,
    public_key: open.content.public_key,
    kem_public_key: open.content.kem_public_key ?? null,
    checksum: "",
    filled_fields: filled(open.content.profile) as FieldName[],
    backup: backup ? open.document : null,
    updated_at: new Date().toISOString(),
  };
}

/** Create the key of a team, or of a section, with a copy for one admin. */
export async function teamKeyFor(
  admin: PublicKeys & { id: string },
  version = 1,
  pair?: KeyPair,
  owner: KeyOwner = ofTeam(ids.team),
): Promise<{ pair: KeyPair; view: Schemas["KeyView"] }> {
  const made = pair ?? (await newKeyPair());
  const own_wrap = await giveKey(made, admin, owner, version);
  return {
    pair: made,
    view: {
      version,
      public_key: made.publicKey,
      kem_public_key: made.kemPublicKey,
      usable: true,
      own_wrap,
      holders: [{ user_id: admin.id, alias: "Ana" }],
      admins: [adminKey(admin.id, "Ana", admin, true)],
    },
  };
}

/** Keep the vault as the server does. */
export function vaultRoutes(
  first: Schemas["VaultView"] | null,
  box: { held: Schemas["VaultView"] | null } = { held: first },
): Routes {
  return {
    "GET /me/vault": () => box.held,
    "PUT /me/vault": ({ body }: { body: unknown }) => {
      const sent = body as Schemas["VaultBody"];
      if (sent.based_on !== (box.held?.revision ?? 0)) {
        return new Reply(409, "vault_changed", "O cofre mudou noutro dispositivo.");
      }
      box.held = {
        ...sent,
        kem_public_key: sent.kem_public_key ?? null,
        backup: sent.backup ?? null,
        updated_at: inDays(0),
      };
      return box.held;
    },
  };
}
