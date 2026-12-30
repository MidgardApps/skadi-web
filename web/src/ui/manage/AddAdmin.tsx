/** Make somebody an admin: a person of the team, or somebody who gets an invitation by mail. */

import { useState } from "react";

import { Choices } from "../parts/Choices.tsx";
import { Action, Form, Input, Select, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Message } from "../parts/States.tsx";
import { useInvite } from "./invite.ts";

interface Person {
  user_id: string;
  alias: string;
}

type Way = "member" | "mail";

const WAYS = [
  { value: "member", label: "Já está na equipa", icon: ICONS.people },
  { value: "mail", label: "Convidar por e-mail", icon: ICONS.invitation },
] as const;

interface Props {
  /** Who could become an admin. */
  people: readonly Person[];
  /** The section to run, or nothing for the whole team. */
  section?: string;
  busy: boolean;
  error: string;
  onChoose: (userId: string) => void;
}

export function AddAdmin(props: Props) {
  const [open, setOpen] = useState(false);
  const [invited, setInvited] = useState(false);
  const [way, setWay] = useState<Way>("member");
  const close = (sent: boolean) => {
    setOpen(false);
    setInvited(sent);
  };
  if (!open) {
    return (
      <>
        {invited ? <Message tone="good">O convite já vai a caminho.</Message> : null}
        <Action icon={ICONS.join} onClick={() => setOpen(true)}>
          Acrescentar administrador
        </Action>
      </>
    );
  }
  const known = props.people.length > 0;
  return (
    <div className="space-y-4 rounded-lg bg-muted p-4">
      {known ? <Choices label="Quem" options={WAYS} value={way} onChange={setWay} /> : null}
      {known && way === "member" ? (
        <ChooseMember {...props} onClose={() => close(false)} />
      ) : (
        <InviteAdmin section={props.section} onClose={close} />
      )}
      <p className="text-sm text-soft">
        Quem administra precisa de um segundo fator. Até o ligar, a pessoa entra como atleta.
      </p>
    </div>
  );
}

function ChooseMember({ people, busy, error, onChoose, onClose }: Props & { onClose: () => void }) {
  return (
    <Form
      onSubmit={(form) => onChoose(value(form, "user_id"))}
      submit="Dar administração"
      icon={ICONS.save}
      busy={busy}
      error={error}
      extra={<Action onClick={onClose}>Cancelar</Action>}
    >
      <Select
        label="Pessoa"
        name="user_id"
        options={people.map((person) => [person.user_id, person.alias])}
      />
    </Form>
  );
}

function InviteAdmin({
  section,
  onClose,
}: {
  section: string | undefined;
  onClose: (sent: boolean) => void;
}) {
  const invite = useInvite(() => onClose(true));
  const send = (form: FormData) => {
    const email = value(form, "email");
    invite.act(
      section
        ? { email, role: "athlete", section_id: section, section_role: "admin" }
        : { email, role: "admin" },
    );
  };
  return (
    <Form
      onSubmit={send}
      submit="Enviar convite"
      icon={ICONS.send}
      busy={invite.busy}
      error={invite.error}
      extra={<Action onClick={() => onClose(false)}>Cancelar</Action>}
    >
      <Input label="E-mail" name="email" type="email" required />
    </Form>
  );
}
