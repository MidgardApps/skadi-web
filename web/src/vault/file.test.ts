import assert from "node:assert/strict";
import test from "node:test";

import type { VaultDocument } from "../crypto/vault.ts";
import { readVaultFile, vaultFile } from "./file.ts";

const ANA = "00000000-0000-4000-8000-0000000000a1";
const vault: VaultDocument = {
  format: "skadi/vault",
  version: 1,
  user_id: ANA,
  revision: 3,
  kdf: { name: "argon2id", memory_kib: 65_536, passes: 3, lanes: 1, salt: "AAAA" },
  wraps: [{ method: "passphrase", iv: "AAAA", ciphertext: "AAAA" }],
  iv: "AAAA",
  ciphertext: "AAAA",
};
const fileOf = (value: unknown) => new Blob([JSON.stringify(value)]);

test("a vault is written and read back", async () => {
  assert.deepEqual(await readVaultFile(vaultFile(vault), ANA), vault);
  assert.equal(vaultFile(vault).type, "application/json");
});

test("a file with a part missing or of another type is not a vault", async () => {
  const { kdf, wraps } = vault;
  const [wrap] = wraps;
  const broken: unknown[] = [
    null,
    [],
    "vault",
    ...Object.keys(vault).map((name) => ({ ...vault, [name]: undefined })),
    ...Object.keys(vault).map((name) => ({ ...vault, [name]: null })),
    { ...vault, format: "skadi/other" },
    { ...vault, version: 2 },
    ...[0, -1, 1.5, "3"].map((revision) => ({ ...vault, revision })),
    { ...vault, wraps: [] },
    { ...vault, wraps: [wrap, null] },
    ...Object.keys(kdf).map((name) => ({ ...vault, kdf: { ...kdf, [name]: undefined } })),
    ...Object.keys(wrap!).map((name) => ({ ...vault, wraps: [{ ...wrap, [name]: 1 }] })),
  ];
  for (const value of broken) {
    await assert.rejects(
      readVaultFile(fileOf(value), ANA),
      /não é um cofre/,
      JSON.stringify(value),
    );
  }
  await assert.rejects(readVaultFile(new Blob(["{"]), ANA), /não é um cofre/);
});

test("a file of another account, or one that is too big, is refused", async () => {
  await assert.rejects(readVaultFile(fileOf(vault), "other"), /de outra conta/);
  const big = { ...vault, ciphertext: "A".repeat(4_000_000) };
  await assert.rejects(readVaultFile(fileOf(big), ANA), /não é um cofre/);
});
