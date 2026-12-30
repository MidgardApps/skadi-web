/**
 * Passkeys as second factor. They are not the passkey of the vault: the server gives another user handle,
 * because a device keeps one passkey for each user of a site and would replace that one.
 */

import type { Schemas } from "./api/client.ts";
import { fromBase64, toBase64 } from "./crypto/bytes.ts";

const known = (ids: readonly string[]): PublicKeyCredentialDescriptor[] =>
  ids.map((id) => ({ type: "public-key", id: fromBase64(id) }));

const text = (bytes: ArrayBuffer): string => toBase64(new Uint8Array(bytes));

/** Say what went wrong in words. The browser does not tell a cancelled dialog from a wrong device. */
function readable(error: unknown): Error {
  return new Error(
    error instanceof DOMException && error.name === "InvalidStateError"
      ? "Este dispositivo já tem uma chave de acesso desta conta."
      : "Não deu para usar a chave de acesso. Tenta outra vez, ou usa um código.",
  );
}

/** Wait for the dialog of the browser, which gives nothing when somebody closes it. */
async function finished(dialog: Promise<Credential | null>): Promise<PublicKeyCredential> {
  const credential = await dialog.catch((error: unknown) => {
    throw readable(error);
  });
  if (!credential) {
    throw readable(credential);
  }
  return credential as PublicKeyCredential;
}

/** Create a passkey for the account. */
export async function makePasskey(
  setup: Schemas["PasskeySetup"],
  user: { email: string; alias: string },
): Promise<Omit<Schemas["NewPasskey"], "name">> {
  const { response } = await finished(
    navigator.credentials.create({
      publicKey: {
        challenge: fromBase64(setup.challenge),
        rp: { id: setup.rp_id, name: "Skadi" },
        user: {
          id: fromBase64(setup.user_handle),
          // The list of the device shows this name, next to the one of the vault.
          name: `${user.email} (segundo fator)`,
          displayName: `${user.alias} (segundo fator)`,
        },
        pubKeyCredParams: setup.algorithms.map((alg) => ({ type: "public-key", alg })),
        excludeCredentials: known(setup.credential_ids),
        // The server names the passkeys after the password, and the password is the other factor.
        authenticatorSelection: { residentKey: "discouraged", userVerification: "preferred" },
        attestation: "none",
      },
    }),
  );
  const made = response as AuthenticatorAttestationResponse;
  return {
    client_data: text(made.clientDataJSON),
    attestation_object: text(made.attestationObject),
  };
}

/** Let one of the passkeys of the account sign the challenge of the server. */
export async function signWithPasskey(
  options: Schemas["PasskeyOptions"],
): Promise<Schemas["PasskeyProof"]> {
  const found = await finished(
    navigator.credentials.get({
      publicKey: {
        challenge: fromBase64(options.challenge),
        rpId: options.rp_id,
        allowCredentials: known(options.credential_ids),
        userVerification: "preferred",
      },
    }),
  );
  const signed = found.response as AuthenticatorAssertionResponse;
  return {
    credential_id: text(found.rawId),
    client_data: text(signed.clientDataJSON),
    authenticator_data: text(signed.authenticatorData),
    signature: text(signed.signature),
  };
}
