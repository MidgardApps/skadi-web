/** The second factor of the account: its methods, new recovery codes, and the way to turn it off. */

import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay } from "../../format.ts";
import { passkeysExist } from "../../vault/passkey.ts";
import { useAction, useServices } from "../context.tsx";
import { Choices } from "../parts/Choices.tsx";
import { Action, Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { AppSetup } from "./FactorApp.tsx";
import { PasskeySetup } from "./FactorPasskey.tsx";
import { Proof, useProve } from "./Proof.tsx";
import { RecoveryCodes } from "./RecoveryCodes.tsx";

type View = Schemas["FactorView"];

// With so few recovery codes it is time for new ones.
const FEW = 2;

/** The page of the second factor in the profile. */
export function Factor() {
  const { read } = useServices();
  const query = useQuery(read.factor());
  const [codes, setCodes] = useState<readonly string[]>([]);
  return (
    <Section
      title="Segundo fator"
      icon={ICONS.factor}
      intro="Um código do teu telemóvel ou uma chave de acesso, além da palavra-passe. Quem descobrir a tua palavra-passe não entra sem ele. Quem administra uma equipa ou uma secção precisa dele."
    >
      {codes.length > 0 ? (
        <RecoveryCodes codes={codes} onKept={() => setCodes([])} />
      ) : (
        <Loaded query={query}>
          {(view) => (view.on ? <On view={view} onCodes={setCodes} /> : <Off onCodes={setCodes} />)}
        </Loaded>
      )}
    </Section>
  );
}

/** A second method comes without codes, because the account keeps the ones that it has. */
type OnCodes = (codes: readonly string[]) => void;

const METHODS = [
  { value: "app", label: "Aplicação de códigos", icon: ICONS.factor },
  { value: "passkey", label: "Chave de acesso", icon: ICONS.finger },
] as const;

function Off({ onCodes }: { onCodes: OnCodes }) {
  const [method, setMethod] = useState<"app" | "passkey">("app");
  return (
    <>
      {passkeysExist() ? (
        <Choices
          label="Como queres confirmar"
          options={METHODS}
          value={method}
          onChange={setMethod}
        />
      ) : null}
      {method === "app" ? <AppSetup onCodes={onCodes} /> : <PasskeySetup onCodes={onCodes} />}
    </>
  );
}

/** What the page asks for now. An object names the passkey to take away. */
type Step = "codes" | "off" | "app" | "no-app" | "passkey" | { passkey: string; name: string };

function On({ view, onCodes }: { view: View; onCodes: OnCodes }) {
  const [step, setStep] = useState<Step | null>(null);
  const left = view.recovery_codes_left;
  const end = () => setStep(null);
  if (step !== null) {
    const kept = (codes: readonly string[]) => {
      end();
      onCodes(codes);
    };
    return <StepForm step={step} onCodes={kept} onEnd={end} />;
  }
  return (
    <div className="space-y-4">
      <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
        <Badge tone="good">Ligado</Badge>
        {left === 1 ? "Resta 1 código de recuperação." : `Restam ${left} códigos de recuperação.`}
      </p>
      {left <= FEW ? (
        <Message tone="warn">Pede códigos novos antes de ficares sem nenhum.</Message>
      ) : null}
      <Methods view={view} onStep={setStep} />
      <div className="flex flex-wrap gap-2">
        {view.app ? null : (
          <Action icon={ICONS.factor} onClick={() => setStep("app")}>
            Juntar a aplicação de códigos
          </Action>
        )}
        {passkeysExist() ? (
          <Action icon={ICONS.finger} onClick={() => setStep("passkey")}>
            Juntar uma chave de acesso
          </Action>
        ) : null}
        <Action icon={ICONS.again} onClick={() => setStep("codes")}>
          Códigos de recuperação novos
        </Action>
        <Action icon={ICONS.leave} look="danger" onClick={() => setStep("off")}>
          Desligar o segundo fator
        </Action>
      </div>
    </div>
  );
}

/** What the account has. The last one goes away only with the whole second factor. */
function Methods({ view, onStep }: { view: View; onStep: (step: Step) => void }) {
  const several = view.passkeys.length + Number(view.app) > 1;
  return (
    <ul className="divide-y divide-line" aria-label="O que tens ligado">
      {view.app ? (
        <Method
          name="Aplicação de códigos"
          detail="Um código de seis algarismos"
          onRemove={several ? () => onStep("no-app") : null}
        />
      ) : null}
      {view.passkeys.map((row) => (
        <Method
          key={row.id}
          name={row.name}
          detail={`Chave de acesso, criada a ${formatDay(row.created_at)}${row.last_used_at ? `, usada a ${formatDay(row.last_used_at)}` : ""}`}
          onRemove={several ? () => onStep({ passkey: row.id, name: row.name }) : null}
        />
      ))}
    </ul>
  );
}

function Method({
  name,
  detail,
  onRemove,
}: {
  name: string;
  detail: string;
  onRemove: (() => void) | null;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span className="min-w-0">
        <span className="block font-medium break-words text-ink">{name}</span>
        <span className="block text-soft">{detail}</span>
      </span>
      {onRemove ? (
        <Action icon={ICONS.remove} look="danger" label={`Tirar ${name}`} onClick={onRemove}>
          Tirar
        </Action>
      ) : null}
    </li>
  );
}

function StepForm({ step, onCodes, onEnd }: { step: Step; onCodes: OnCodes; onEnd: () => void }) {
  const cancel = <Action onClick={onEnd}>Cancelar</Action>;
  if (typeof step === "object") {
    return <Remove step={step} onEnd={onEnd} cancel={cancel} />;
  }
  switch (step) {
    case "app":
      return <AppSetup onCodes={onCodes} cancel={cancel} />;
    case "passkey":
      return <PasskeySetup onCodes={onCodes} cancel={cancel} />;
    case "codes":
      return <NewCodes onCodes={onCodes} cancel={cancel} />;
    default:
      return <Remove step={step} onEnd={onEnd} cancel={cancel} />;
  }
}

function NewCodes({ onCodes, cancel }: { onCodes: OnCodes; cancel: ReactNode }) {
  const { api } = useServices();
  const prove = useProve();
  const renew = useAction(
    async (form: FormData) =>
      ask(api.POST("/api/v1/auth/factor/recovery-codes", { body: await prove(form) })),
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

/** The texts for what goes away. */
function removal(step: Exclude<Step, "codes" | "app" | "passkey">): {
  text: string;
  submit: string;
} {
  if (step === "off") {
    return {
      text: "Voltas a entrar só com a palavra-passe, e deixas de poder administrar equipas e secções.",
      submit: "Desligar",
    };
  }
  const name = step === "no-app" ? "a aplicação de códigos" : `a chave de acesso ${step.name}`;
  return {
    text: `Deixas de poder confirmar com ${name}. O resto fica como está.`,
    submit: "Tirar",
  };
}

function Remove({
  step,
  onEnd,
  cancel,
}: {
  step: Exclude<Step, "codes" | "app" | "passkey">;
  onEnd: () => void;
  cancel: ReactNode;
}) {
  const { api } = useServices();
  const prove = useProve();
  const { text, submit } = removal(step);
  const remove = useAction(async (form: FormData) => {
    const body = await prove(form);
    if (typeof step === "object") {
      const params = { path: { passkey_id: step.passkey } };
      return ask(api.POST("/api/v1/auth/factor/passkeys/{passkey_id}/remove", { params, body }));
    }
    return ask(
      step === "off"
        ? api.POST("/api/v1/auth/factor/off", { body })
        : api.POST("/api/v1/auth/factor/app/remove", { body }),
    );
  }, onEnd);
  return (
    <Form
      icon={ICONS.leave}
      onSubmit={remove.act}
      submit={submit}
      busy={remove.busy}
      error={remove.error}
      look="danger"
      extra={cancel}
    >
      <p className="text-sm text-soft">{text}</p>
      <Proof />
    </Form>
  );
}
