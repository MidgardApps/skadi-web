/** The `.vault` file. It is the encrypted document, so it can be stored anywhere. */

import type { VaultDocument } from "../crypto/vault.ts";

const MAX_BYTES = 4_000_000;

/** Write the file. */
export function vaultFile(document: VaultDocument): Blob {
  return new Blob([JSON.stringify(document)], { type: "application/json" });
}

type Loose = Record<string, unknown>;

const fields = (value: unknown): Loose =>
  typeof value === "object" && value !== null ? (value as Loose) : {};

const areTexts = (item: Loose, names: readonly string[]): boolean =>
  names.every((name) => typeof item[name] === "string");

const isKdf = (kdf: Loose): boolean =>
  areTexts(kdf, ["name", "salt"]) &&
  ["memory_kib", "passes", "lanes"].every((name) => Number.isInteger(kdf[name]));

const isHeader = ({ format, version, revision }: Loose): boolean =>
  format === "skadi/vault" &&
  version === 1 &&
  Number.isSafeInteger(revision) &&
  Number(revision) > 0;

const isWraps = (wraps: unknown): boolean =>
  Array.isArray(wraps) &&
  wraps.length > 0 &&
  wraps.every((wrap) => areTexts(fields(wrap), ["method", "iv", "ciphertext"]));

/** Whether the file has the parts of a vault. Decryption then proves that they belong together. */
function isVault(value: unknown): value is VaultDocument {
  const vault = fields(value);
  return (
    isHeader(vault) &&
    areTexts(vault, ["user_id", "iv", "ciphertext"]) &&
    isKdf(fields(vault.kdf)) &&
    isWraps(vault.wraps)
  );
}

/** Read a file, and refuse one of another account. */
export async function readVaultFile(file: Blob, userId: string): Promise<VaultDocument> {
  const value =
    file.size <= MAX_BYTES
      ? ((await file
          .text()
          .then(JSON.parse)
          .catch(() => null)) as unknown)
      : null;
  if (!isVault(value)) {
    throw new Error("Este ficheiro não é um cofre.");
  }
  if (value.user_id !== userId) {
    throw new Error("Este cofre é de outra conta.");
  }
  return value;
}
