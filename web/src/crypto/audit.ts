/** The log that says who asked for, got, or exported the data of an athlete. */

import { concat, context, prefix, utf8 } from "./bytes.ts";
import { sha256, verify } from "./primitives.ts";

/** The hash before the first entry. */
export const NO_HASH = "0".repeat(64);

/** One entry as the server signs it. */
export interface AuditEntry {
  sequence: number;
  at: string;
  athlete_id: string;
  team_id: string;
  actor_id: string | null;
  action: string;
  race_id: string;
  envelope_id: string | null;
  fields: string[];
}

/** An entry with its place in the chain. */
export interface AuditLine {
  entry: string;
  hash: string;
  signature: string;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Read an entry. */
export function readEntry(line: AuditLine): AuditEntry {
  return JSON.parse(line.entry) as AuditEntry;
}

/** The last entry that a device holds. */
interface Head {
  sequence: number;
  hash: string;
}

async function follows(head: Head, line: AuditLine, publicKey: string): Promise<boolean> {
  const digest = await sha256(concat(prefix("skadi/audit/1", head.hash), utf8(line.entry)));
  const next = readEntry(line).sequence === head.sequence + 1;
  return next && hex(digest) === line.hash && (await verify(publicKey, digest, line.signature));
}

/** A new key of the server, signed with the key before it (protocol 7.8). */
export interface Handover {
  old_public_key: string;
  public_key: string;
  from_sequence: number;
  signature: string;
}

/** Return the key that signs the entry with a number. */
export type KeyAt = (sequence: number) => string;

async function accepted(change: Handover, held: string): Promise<boolean> {
  const said = context("skadi/audit-key-change/1", change.from_sequence, change.public_key);
  return change.old_public_key === held && (await verify(held, said, change.signature));
}

/** Leave out the changes from before the key that the device holds. */
function changesFrom(held: string, changes: readonly Handover[]): readonly Handover[] {
  const start = changes.findIndex((change) => change.old_public_key === held);
  return start < 0 ? [] : changes.slice(start);
}

/**
 * Follow the changes of the key from the one that the device holds to the one of today. Return `null`
 * when they do not lead there, or when one of them changes entries that the device already has. A
 * device without a key trusts the first one that it sees.
 */
export async function keysAfter(
  copy: { sequence: number; public_key: string },
  changes: readonly Handover[],
  today: string,
): Promise<KeyAt | null> {
  const first = copy.public_key || (changes[0]?.old_public_key ?? today);
  const ahead = changesFrom(first, changes);
  let held = first;
  let from = copy.sequence + 1;
  for (const change of ahead) {
    if (change.from_sequence < from || !(await accepted(change, held))) {
      return null;
    }
    held = change.public_key;
    from = change.from_sequence;
  }
  const keyAt: KeyAt = (sequence) =>
    ahead.filter((change) => change.from_sequence <= sequence).at(-1)?.public_key ?? first;
  return held === today ? keyAt : null;
}

/** Check that a page continues the chain. Return the new head, or `null` when it does not. */
export async function continues(
  head: Head,
  lines: AuditLine[],
  keyAt: KeyAt,
): Promise<Head | null> {
  let last = head;
  for (const line of lines) {
    if (!(await follows(last, line, keyAt(last.sequence + 1)))) {
      return null;
    }
    last = { sequence: last.sequence + 1, hash: line.hash };
  }
  return last;
}
