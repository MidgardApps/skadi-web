/** The password, and the code of an account with a second factor, before something that matters. */

import { useQuery } from "@tanstack/react-query";
import type { ComponentProps } from "react";

import { useServices } from "../context.tsx";
import { Input, value } from "../parts/Form.tsx";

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
  const on = useFactorOn();
  return (
    <>
      <Input
        label="A tua palavra-passe"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      {on ? <CodeInput /> : null}
    </>
  );
}

/** Read the fields of `Proof`. An account without a second factor sends no code. */
export function proofOf(form: FormData): { password: string; code?: string } {
  const code = value(form, "code");
  return { password: String(form.get("password")), ...(code ? { code } : {}) };
}
