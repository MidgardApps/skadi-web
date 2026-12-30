/** Set the authenticator app up: the picture, the key to type, and the first code. */

import { useState, type ReactNode } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { CopyButton, CopyState, useCopy } from "../parts/CopyButton.tsx";
import { Action, Form, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Facts } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";
import { CodeInput, Proof, useProve } from "./Proof.tsx";
import { QrCode } from "./QrCode.tsx";

/** The way to add the app, also next to a passkey. */
export function AppSetup({
  onCodes,
  cancel,
}: {
  onCodes: (codes: readonly string[]) => void;
  cancel?: ReactNode;
}) {
  const { api } = useServices();
  const prove = useProve();
  const [setup, setSetup] = useState<Schemas["FactorSetup"] | null>(null);
  const start = useAction(
    async (form: FormData) =>
      ask(api.POST("/api/v1/auth/factor/setup", { body: await prove(form) })),
    setSetup,
  );
  if (setup) {
    return <Confirm setup={setup} onCodes={onCodes} onCancel={() => setSetup(null)} />;
  }
  return (
    <Form
      icon={ICONS.factor}
      onSubmit={start.act}
      submit="Ligar a aplicação"
      busy={start.busy}
      error={start.error}
      extra={cancel}
    >
      <p className="text-sm text-soft">
        Precisas de uma aplicação de códigos no telemóvel, como o Aegis, o Google Authenticator ou o
        gestor de palavras-passe que já usas.
      </p>
      <Proof />
    </Form>
  );
}

function Confirm({
  setup,
  onCodes,
  onCancel,
}: {
  setup: Schemas["FactorSetup"];
  onCodes: (codes: readonly string[]) => void;
  onCancel: () => void;
}) {
  const { api } = useServices();
  const confirm = useAction(
    (form: FormData) =>
      ask(api.POST("/api/v1/auth/factor/confirm", { body: { code: value(form, "code") } })),
    ({ codes }) => onCodes(codes),
  );
  return (
    <Form
      icon={ICONS.check}
      onSubmit={confirm.act}
      submit="Confirmar"
      busy={confirm.busy}
      error={confirm.error}
      extra={<Action onClick={onCancel}>Cancelar</Action>}
    >
      <ol className="list-decimal space-y-3 pl-5 text-sm text-ink">
        <li className="space-y-2">
          <p>Lê esta imagem com a aplicação de códigos.</p>
          <QrCode text={setup.address} label="Imagem para a aplicação de códigos" />
          <p className="text-soft">
            Estás no telemóvel?{" "}
            <a href={setup.address} className={buttonClass("link")}>
              Abrir na aplicação
            </a>
          </p>
          <TypedKey setup={setup} />
        </li>
        <li>Escreve o código de seis algarismos que ela mostra.</li>
      </ol>
      <CodeInput label="Código da aplicação" inputMode="numeric" maxLength={7} />
      <p className="text-xs text-soft">As sessões nos teus outros dispositivos terminam.</p>
    </Form>
  );
}

/** The key for an app that reads no picture, such as one on the same phone or on a computer. */
function TypedKey({ setup }: { setup: Schemas["FactorSetup"] }) {
  // Groups of four are easier to type. The app wants no spaces.
  const key = setup.key.replaceAll(" ", "");
  const copy = useCopy(key);
  const account = decodeURIComponent(new URL(setup.address).pathname).split("/").at(-1);
  return (
    <div className="-ml-5 space-y-2 rounded-lg bg-muted p-3">
      <p className="font-medium">Sem câmara? Escreve a chave na aplicação.</p>
      <p>
        <code aria-label="Chave" className="font-mono text-base break-words select-all">
          {key.match(/.{1,4}/g)?.join(" ")}
        </code>
      </p>
      <CopyButton copy={copy}>Copiar a chave</CopyButton>
      <CopyState copy={copy} done="A chave está copiada. Não a guardes noutro sítio." />
      <Facts
        rows={[
          ["Conta", account],
          ["Tipo", "Baseado no tempo (TOTP)"],
          ["Código", "6 algarismos, a cada 30 segundos"],
        ]}
      />
      <p className="text-soft">Os espaços não contam.</p>
    </div>
  );
}
