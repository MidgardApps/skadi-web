import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useVault } from "../vault/VaultProvider.tsx";
import { useSignedOut } from "./signOut.ts";

/**
 * Lock the vault and drop every answer that was read, which a sign-out and a deleted account both need.
 * `signedOut` also says that nobody is signed in, so the sign-in page opens.
 */
export function useWipe() {
  const { lock } = useVault();
  const client = useQueryClient();
  const wipe = useCallback(() => {
    lock();
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
  }, [client, lock]);
  return { wipe, signedOut: useSignedOut() };
}
