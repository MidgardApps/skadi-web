/** The password, and the second factor of an account that has one, before something that matters. */

import { useQuery } from "@tanstack/react-query";
import { useCallback, useState, type ComponentProps } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { signWithPasskey } from "../../passkeyFactor.ts";
import { passkeysExist } from "../../vault/passkey.ts";
import { useServices } from "../context.tsx";
import { Action, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";

/** Tell whether the account has a second factor. */
export function useFactorOn(): boolean {
  const { read } = useServices();
  return useQuery(read.factor()).data?.on ?? false;
}

/** The field for a code. Without `label` it takes one of the app or a recovery code. */
export function CodeInput({
  label = "Código da aplicação ou de recuperação",
  ...rest
}: Partial<ComponentProps<typeof Input>>) {
  return (
    <Input
      label={label}
      name="code"
      autoComplete="one-time-code"
      autoCapitalize="none"
      spellCheck={false}
      minLength={6}
      maxLength={40}
      required
      {...rest}
    />
  );
}

/** The fields that prove who is asking. */
export function Proof() {
  const { read } = useServices();
  const factor = useQuery(read.factor()).data;
  return (
    <>
      <Input
        label="A tua palavra-passe"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      {factor?.on ? <SecondProof factor={factor} /> : null}
    </>
  );
}

/** A passkey when this browser can use one, or a code. The passkey signs when the form is sent. */
function SecondProof({ factor }: { factor: Schemas["FactorView"] }) {
  const able = factor.passkeys.length > 0 && passkeysExist();
  const [typing, setTyping] = useState(!able);
  const change = able ? (
    <Action look="link" onClick={() => setTyping(!typing)}>
      {typing ? "Usar a chave de acesso" : "Usar um código"}
    </Action>
  ) : null;
  return typing ? (
    <div>
      <CodeInput {...(factor.app ? {} : { label: "Código de recuperação" })} />
      {change}
    </div>
  ) : (
    <div className="space-y-1 text-sm text-ink">
      <input type="hidden" name="method" value="passkey" />
      <p className="flex items-center gap-2">
        <ICONS.finger aria-hidden="true" className="size-4 shrink-0 text-accent" />
        Ao enviares, o dispositivo pede a tua chave de acesso.
      </p>
      {change}
    </div>
  );
}

/** What the API takes as proof. An account without a second factor sends only the password. */
type Identity = Schemas["Identity"];

/** Return the function that reads the fields of `Proof`. With a passkey it asks the device to sign. */
export function useProve(): (form: FormData) => Promise<Identity> {
  const { api } = useServices();
  return useCallback(
    async (form) => {
      const password = String(form.get("password"));
      if (value(form, "method") === "passkey") {
        const options = await ask(api.POST("/api/v1/auth/factor/proof"));
        return { password, passkey: await signWithPasskey(options) };
      }
      const code = value(form, "code");
      return { password, ...(code ? { code } : {}) };
    },
    [api],
  );
}
