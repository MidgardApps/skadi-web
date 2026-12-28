/** Which copy of the vault counts: the one on this device or the one on the server. */

import type { Schemas } from "../api/client.ts";
import type { StoredVault } from "./store.ts";

type ServerVault = Schemas["VaultView"] | null;

/** What is known before anybody types a passphrase. */
export interface Copies {
  stored: StoredVault | null;
  server: ServerVault;
}

/** The copy that opens, and whether the server offered a backup that goes back in time. */
export interface Choice {
  vault: StoredVault | null;
  rollback: boolean;
}

/**
 * Choose the copy (protocol 7.6). A backup counts only when its revision is the one that the server
 * reports, also on a device without a vault. It replaces a stored document only when it is newer.
 */
export function choose({ stored, server }: Copies): Choice {
  if (!server?.backup) {
    return { vault: stored, rollback: false };
  }
  const { revision, backup } = server;
  const mine = stored ? stored.document.revision : 0;
  if (backup.revision !== revision || revision < mine) {
    return { vault: stored, rollback: true };
  }
  const newer = { document: backup, synced: revision, backup: true };
  return { vault: revision > mine ? newer : stored, rollback: false };
}

/** Choose the newest copy that this device can open. */
export function newest(copies: Copies): StoredVault | null {
  return choose(copies).vault;
}

/** Whether another device changed the vault and left no copy to read. */
export function isBehind({ stored, server }: Copies): boolean {
  return Boolean(stored && server && !server.backup && server.revision > stored.synced);
}
