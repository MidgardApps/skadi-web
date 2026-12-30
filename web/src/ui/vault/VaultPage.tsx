import { useState } from "react";
import { Outlet } from "react-router";

import { formatDay, today } from "../../format.ts";
import type { FieldName, Profile } from "../../crypto/vault.ts";
import { withContent, type Consent, type OpenVault } from "../../vault/content.ts";
import {
  expiring,
  FIELDS,
  filled,
  newProblems,
  problems,
  tidy,
  type FieldGroup,
} from "../../vault/fields.ts";
import { useAction } from "../context.tsx";
import { yearsFrom } from "../../dateParts.ts";
import { DateField } from "../parts/DateField.tsx";
import { Action, Form, Input, Select, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page, Section } from "../parts/Page.tsx";
import { Failure, Message } from "../parts/States.tsx";
import { Tabs, type Tab } from "../parts/Tabs.tsx";
import { VaultGate } from "./Gate.tsx";
import { useVault } from "./VaultProvider.tsx";

const TABS: readonly Tab[] = [
  { to: "/cofre", label: "Dados", icon: ICONS.data },
  { to: "/cofre/partilhas", label: "Partilhas", icon: ICONS.shares },
  { to: "/cofre/registo", label: "Acessos", icon: ICONS.accesses },
  { to: "/cofre/seguranca", label: "Segurança e cópias", icon: ICONS.safety },
];

/** The frame of the vault pages. */
export function VaultFrame() {
  const { status, stored, lock, rollback } = useVault();
  return (
    <Page
      title="Cofre"
      intro="Os teus dados pessoais, cifrados."
      actions={
        status === "open" ? (
          <Action icon={ICONS.lock} onClick={lock}>
            Fechar o cofre
          </Action>
        ) : null
      }
    >
      <Tabs label="Cofre" tabs={TABS} exact="/cofre" />
      {rollback ? (
        <Message tone="warn">
          {stored
            ? "O servidor ofereceu uma cópia do cofre mais antiga do que a deste dispositivo. Ficou a cópia deste dispositivo."
            : "O servidor ofereceu uma cópia antiga do cofre, por isso não a abri. Traz o cofre de um ficheiro ou usa outro dispositivo."}{" "}
          Se não foste tu a repor uma versão antiga, fala com quem gere o serviço.
        </Message>
      ) : null}
      <Outlet />
    </Page>
  );
}

/** The data of the vault, and what the teams may ask of it. */
export function VaultPage() {
  return (
    <VaultGate>
      {(open) => (
        <>
          <Completeness profile={open.content.profile} />
          <Data open={open} />
          <ConsentChoice open={open} />
        </>
      )}
    </VaultGate>
  );
}

function Completeness({ profile }: { profile: Profile }) {
  const done = filled(profile).length;
  const ending = expiring(profile, today());
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="flex justify-between text-sm text-soft">
          <span>Campos preenchidos</span>
          <span className="font-semibold text-ink tabular-nums">
            {done} de {FIELDS.length}
          </span>
        </p>
        <progress
          value={done}
          max={FIELDS.length}
          aria-label="Campos preenchidos"
          className="h-2 w-full appearance-none overflow-hidden rounded-full bg-strong [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-strong [&::-webkit-progress-value]:bg-accent"
        />
      </div>
      {ending.length > 0 ? (
        <Message tone="warn">
          {ending.map((item) => (
            <p key={item.name}>
              {item.label}: {item.expired ? "caducou a" : "termina a"} {formatDay(item.day)}.
            </p>
          ))}
        </Message>
      ) : null}
    </div>
  );
}

function readProfile(form: FormData): Profile {
  return tidy(Object.fromEntries(FIELDS.map(({ name }) => [name, value(form, name)])));
}

const GROUPS: readonly [FieldGroup, string][] = [
  ["person", "Pessoa"],
  ["contact", "Contactos"],
  ["sport", "Desporto"],
];

function Data({ open }: { open: OpenVault }) {
  const { change } = useVault();
  const stored = open.content.profile;
  // A value from before the checks shows what is wrong with it, and does not stop the others.
  const [wrong, setWrong] = useState(() => problems(stored));
  const [saves, setSaves] = useState(0);
  const store = useAction(async (form: FormData) => {
    const profile = readProfile(form);
    setWrong(problems(profile));
    if (Object.keys(newProblems(profile, stored)).length > 0) {
      throw new Error("Há valores por corrigir.");
    }
    await change((now) => withContent(now, { profile }));
    // The fields start again with what is stored, such as a number without its spaces.
    setSaves((before) => before + 1);
  });
  return (
    <Section
      title="Dados de inscrição"
      icon={ICONS.data}
      intro="Preenche só o que quiseres. Sem um campo, a equipa pode ter de to pedir."
    >
      {store.done ? <Message tone="good">Dados guardados.</Message> : null}
      <Form
        onSubmit={store.act}
        submit="Guardar"
        icon={ICONS.save}
        busy={store.busy}
        error={store.error}
      >
        {GROUPS.map(([group, title]) => (
          <fieldset key={`${group}${saves}`} className="space-y-3">
            <legend className="text-sm font-semibold text-soft">{title}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.filter((field) => field.group === group).map((field) => (
                <DataField
                  key={field.name}
                  field={field}
                  initial={stored[field.name] ?? ""}
                  problem={wrong[field.name]}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </Form>
    </Section>
  );
}

/** The years that make sense for a date: of birth, or of a document that ends. */
function yearsOf(name: FieldName): string[] {
  const now = Number(today().slice(0, 4));
  return name === "birth_date" ? yearsFrom(now - 5, now - 100) : yearsFrom(now - 1, now + 10);
}

function DataField({
  field: { name, label, type, options, help, autoComplete = "off", digits },
  initial,
  problem,
}: {
  field: (typeof FIELDS)[number];
  initial: string;
  problem: string | undefined;
}) {
  if (type === "date") {
    return (
      <DateField
        label={label}
        name={name}
        years={yearsOf(name)}
        defaultValue={initial}
        problem={problem}
      />
    );
  }
  const common = { name, label, help, problem, defaultValue: initial, autoComplete };
  return options ? (
    <Select {...common} options={[["", "—"], ...options]} />
  ) : (
    <Input {...common} type={type} inputMode={digits ? "numeric" : undefined} maxLength={200} />
  );
}

const CHOICES: readonly [Consent, string, string][] = [
  [
    "ask",
    "Perguntar sempre",
    "A equipa pede, tu recebes um aviso e escolhes os campos. A partilha dura no máximo 72 horas.",
  ],
  [
    "signup",
    "Aprovar quando me inscrevo",
    "Partilhas logo que escolhes uma prova, e a equipa inscreve-te mesmo que estejas sem ligação. Dura até 72 horas depois do prazo da equipa, no máximo 30 dias.",
  ],
];

function ConsentChoice({ open }: { open: OpenVault }) {
  const { change } = useVault();
  const choose = useAction((consent: Consent) => change((now) => withContent(now, { consent })));
  return (
    <Section title="Como partilhar" icon={ICONS.shares}>
      <Failure text={choose.error} />
      <fieldset disabled={choose.busy} className="space-y-1">
        <legend className="sr-only">Como partilhar</legend>
        {CHOICES.map(([mode, label, help]) => (
          <label key={mode} className="flex gap-3 rounded-lg p-2 text-sm hover:bg-muted">
            <input
              type="radio"
              name="consent"
              checked={open.content.consent === mode}
              onChange={() => choose.act(mode)}
              className="mt-0.5 size-5 shrink-0 accent-(--accent)"
            />
            <span>
              <span className="font-medium text-ink">{label}</span>
              <span className="block text-soft">{help}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Section>
  );
}
