/** The public keys that the server lists, in the form that the protocol uses. */

import type { PublicKeys } from "../crypto/primitives.ts";

/** Return the keys of a user or a team, or nothing when there are none. */
export function keysOf(listed: {
  public_key: string | null;
  kem_public_key?: string | null;
}): PublicKeys | null {
  return listed.public_key
    ? { publicKey: listed.public_key, kemPublicKey: listed.kem_public_key ?? null }
    : null;
}
