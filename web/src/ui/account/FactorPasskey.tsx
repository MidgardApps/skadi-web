/** Create a passkey as second factor. */

import type { ReactNode } from "react";

import { ask } from "../../api/client.ts";
import { makePasskey } from "../../passkeyFactor.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { useMe } from "../session.tsx";
import { Proof, useProve } from "./Proof.tsx";

/** The way to add a passkey, also next to the app or to another passkey. */
export function PasskeySetup({
  onCodes,
  cancel,
}: {
  onCodes: (codes: readonly string[]) => void;
  cancel?: ReactNode;
}) {
  const { api } = useServices();
  const me = useMe();
  const prove = useProve();
  const add = useAction(
    async (form: FormData) => {
      const body = await prove(form);
      const setup = await ask(api.POST("/api/v1/auth/factor/passkeys/setup", { body }));
      const made = await makePasskey(setup, me);
      return ask(
        api.POST("/api/v1/auth/factor/passkeys", { body: { name: value(form, "name"), ...made } }),
      );
    },
    ({ codes }) => onCodes(codes),
  );
  return (
    <Form
      icon={ICONS.finger}
      onSubmit={add.act}
      submit="Criar chave de acesso"
      busy={add.busy}
      error={add.error}
      extra={cancel}
    >
      <p className="text-sm text-soft">
        Confirmas com a impressão digital, o rosto ou o PIN do dispositivo, sem escrever códigos.
        Não é a chave de acesso do cofre: essa continua a existir à parte.
      </p>
      <Input
        label="Nome desta chave"
        name="name"
        maxLength={80}
        required
        placeholder="Telemóvel"
        help="Para a reconheceres na lista."
      />
      <Proof />
    </Form>
  );
}
