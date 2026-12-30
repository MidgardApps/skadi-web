/** The second factor of the account: set it up, get new recovery codes, and turn it off. */

import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { CopyButton, CopyState, useCopy } from "../parts/CopyButton.tsx";
import { download } from "../parts/download.ts";
import { Action, Form, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Facts, Section } from "../parts/Page.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { CodeInput, Proof, proofOf } from "./Proof.tsx";
import { QrCode } from "./QrCode.tsx";

// With so few recovery codes it is time for new ones.
const FEW = 2;

/** The page of the second factor in the profile. */
export function Factor() {
  const { read } = useServices();
  const query = useQuery(read.factor());
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  return (
    <Section
      title="Segundo fator"
      icon={ICONS.factor}
      intro="Um código do teu telemóvel, além da palavra-passe. Quem descobrir a tua palavra-passe não entra sem ele. Quem administra uma equipa ou uma secção precisa dele."
    >
      {codes ? (
        <RecoveryCodes codes={codes} onKept={() => setCodes(null)} />
      ) : (
        <Loaded query={query}>
          {({ on, recovery_codes_left }) =>
            on ? <On left={recovery_codes_left} onCodes={setCodes} /> : <Off onCodes={setCodes} />
          }
        </Loaded>
      )}
    </Section>
  );
}

type OnCodes = (codes: readonly string[]) => void;

function Off({ onCodes }: { onCodes: OnCodes }) {
  const { api } = useServices();
  const [setup, setSetup] = useState<Schemas["FactorSetup"] | null>(null);
  const start = useAction(
    (form: FormData) =>
      ask(
        api.POST("/api/v1/auth/factor/setup", { body: { password: String(form.get("password")) } }),
      ),
    setSetup,
  );
  if (setup) {
    return <Confirm setup={setup} onCodes={onCodes} onCancel={() => setSetup(null)} />;
  }
  return (
    <Form
      icon={ICONS.factor}
      onSubmit={start.act}
      submit="Ligar o segundo fator"
      busy={start.busy}
      error={start.error}
    >
      <p className="text-sm text-soft">
        Precisas de uma aplicação de códigos no telemóvel, como o Aegis, o Google Authenticator ou o
        gestor de palavras-passe que já usas.
      </p>
      <Input
        label="A tua palavra-passe"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
    </Form>
  );
}

function Confirm({
  setup,
  onCodes,
  onCancel,
}: {
  setup: Schemas["FactorSetup"];
  onCodes: OnCodes;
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

function RecoveryCodes({ codes, onKept }: { codes: readonly string[]; onKept: () => void }) {
  const text = `${codes.join("\n")}\n`;
  const copy = useCopy(text);
  return (
    <div className="space-y-4">
      <Message tone="warn">
        <p className="font-semibold">Guarda estes códigos de recuperação agora.</p>
        <p>
          Só aparecem aqui uma vez. Sem o telemóvel, cada um serve para entrar uma vez. Guarda-os
          fora do telemóvel, por exemplo em papel.
        </p>
      </Message>
      <ul
        aria-label="Códigos de recuperação"
        className="grid gap-x-6 gap-y-1 font-mono text-sm text-ink sm:grid-cols-2"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <CopyButton copy={copy} />
        <Action
          icon={ICONS.download}
          onClick={() =>
            download(new Blob([text], { type: "text/plain" }), "skadi-codigos-de-recuperacao.txt")
          }
        >
          Guardar num ficheiro
        </Action>
        <Action icon={ICONS.check} look="main" onClick={onKept}>
          Já os guardei
        </Action>
      </div>
      <CopyState copy={copy} done="Os códigos estão copiados." />
    </div>
  );
}

type Step = "codes" | "off";

function On({ left, onCodes }: { left: number; onCodes: OnCodes }) {
  const [step, setStep] = useState<Step | null>(null);
  const cancel = <Action onClick={() => setStep(null)}>Cancelar</Action>;
  return (
    <div className="space-y-4">
      <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
        <Badge tone="good">Ligado</Badge>
        {left === 1 ? "Resta 1 código de recuperação." : `Restam ${left} códigos de recuperação.`}
      </p>
      {left <= FEW ? (
        <Message tone="warn">Pede códigos novos antes de ficares sem nenhum.</Message>
      ) : null}
      {step === "codes" ? <NewCodes onCodes={onCodes} cancel={cancel} /> : null}
      {step === "off" ? <TurnOff cancel={cancel} /> : null}
      {step === null ? (
        <div className="flex flex-wrap gap-2">
          <Action icon={ICONS.again} onClick={() => setStep("codes")}>
            Códigos de recuperação novos
          </Action>
          <Action icon={ICONS.leave} look="danger" onClick={() => setStep("off")}>
            Desligar o segundo fator
          </Action>
        </div>
      ) : null}
    </div>
  );
}

function NewCodes({ onCodes, cancel }: { onCodes: OnCodes; cancel: ReactNode }) {
  const { api } = useServices();
  const renew = useAction(
    (form: FormData) =>
      ask(api.POST("/api/v1/auth/factor/recovery-codes", { body: proofOf(form) })),
    ({ codes }) => onCodes(codes),
  );
  return (
    <Form
      icon={ICONS.again}
      onSubmit={renew.act}
      submit="Criar códigos novos"
      busy={renew.busy}
      error={renew.error}
      extra={cancel}
    >
      <p className="text-sm text-soft">Os códigos que tens deixam de servir.</p>
      <Proof />
    </Form>
  );
}

function TurnOff({ cancel }: { cancel: ReactNode }) {
  const { api } = useServices();
  const off = useAction((form: FormData) =>
    ask(api.POST("/api/v1/auth/factor/off", { body: proofOf(form) })),
  );
  return (
    <Form
      icon={ICONS.leave}
      onSubmit={off.act}
      submit="Desligar"
      busy={off.busy}
      error={off.error}
      look="danger"
      extra={cancel}
    >
      <p className="text-sm text-soft">
        Voltas a entrar só com a palavra-passe, e deixas de poder administrar equipas e secções.
      </p>
      <Proof />
    </Form>
  );
}
