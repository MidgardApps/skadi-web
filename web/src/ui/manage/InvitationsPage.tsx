import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, Select, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { InScope, type Scope } from "./Scope.tsx";
import { sameInvitation, useInvite } from "./invite.ts";

type Invitation = Schemas["InvitationView"];

/** Invitations into the team, or into the sections that the account runs. */
export function InvitationsPage() {
  return (
    <Page title="Convites" intro="O convite vai por e-mail e serve uma vez.">
      <InScope>{(scope) => <Invite key={scope.id ?? ""} scope={scope} />}</InScope>
      <Waiting />
    </Page>
  );
}

function Invite({ scope }: { scope: Scope }) {
  const [round, setRound] = useState(0);
  const invite = useInvite(() => setRound(round + 1));
  const send = (form: FormData) => {
    const email = value(form, "email");
    const role = value(form, "role") as Schemas["Role"];
    invite.act(
      scope.id
        ? { email, role: "athlete", section_id: scope.id, section_role: role }
        : { email, role },
    );
  };
  return (
    <Section
      title={scope.id ? `Convidar para ${scope.name}` : "Convidar para a equipa"}
      icon={ICONS.invitation}
      intro={scope.id ? "A pessoa entra na equipa e logo nesta secção." : undefined}
    >
      {invite.done ? <Message tone="good">O convite já vai a caminho.</Message> : null}
      <Form
        key={round}
        onSubmit={send}
        submit="Convidar"
        icon={ICONS.send}
        busy={invite.busy}
        error={invite.error}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="E-mail" name="email" type="email" required />
          <Select
            label="Papel"
            name="role"
            defaultValue="athlete"
            options={[
              ["athlete", "Atleta"],
              ["admin", scope.id ? "Administração da secção" : "Administração da equipa"],
            ]}
          />
        </div>
      </Form>
    </Section>
  );
}

function Waiting() {
  const { api, read } = useServices();
  const { id } = useTeam();
  const query = useQuery(read.invitations(id));
  const names = useQuery(read.sections(id)).data ?? [];
  // A new invitation takes the place of the old one, and the old link stops working.
  const again = useInvite();
  const cancel = useAction((invitation: string) =>
    ask(
      api.DELETE("/api/v1/teams/{team_id}/invitations/{invitation_id}", {
        params: { path: { team_id: id, invitation_id: invitation } },
      }),
    ),
  );
  return (
    <Loaded query={query}>
      {(rows) =>
        rows.length > 0 ? (
          <Section title="Por aceitar" icon={ICONS.next}>
            <Failure text={cancel.error || again.error} />
            <ul className="divide-y divide-line text-sm">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="break-all text-ink">
                    {row.email}
                    <span className="block text-xs break-normal text-soft">
                      {placeOf(row, names)}. {mailState(row)}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {row.state === "sending" ? null : (
                      <Action
                        icon={ICONS.send}
                        busy={again.busy}
                        onClick={() => again.act(sameInvitation(row))}
                        label={`Enviar de novo o convite de ${row.email}`}
                      >
                        Enviar de novo
                      </Action>
                    )}
                    <Action
                      icon={ICONS.remove}
                      busy={cancel.busy}
                      onClick={() => cancel.act(row.id)}
                      label={`Cancelar convite de ${row.email}`}
                    >
                      {row.state === "expired" ? "Apagar" : "Cancelar"}
                    </Action>
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        ) : (
          <Empty title="Sem convites por aceitar" icon={ICONS.invitation} />
        )
      }
    </Loaded>
  );
}

/** Say what the person will be, and where. */
function placeOf(row: Invitation, sections: readonly { id: string; name: string }[]): string {
  const section = sections.find((item) => item.id === row.section_id)?.name;
  if (row.role === "admin") {
    return "Administração da equipa";
  }
  if (!section) {
    return "Atleta da equipa";
  }
  return row.section_role === "admin" ? `Administração de ${section}` : `Atleta em ${section}`;
}

/** What happened to the mail of an invitation. A state that this version does not know says the least. */
function mailState({ state, expires_at }: Invitation): string {
  const day = formatDay(expires_at);
  const texts: Record<string, string> = {
    sending: "O e-mail ainda não saiu.",
    sent: `E-mail enviado, válido até ${day}.`,
    failed: "O e-mail falhou. Confirma o endereço e envia de novo.",
    expired: `Expirou a ${day}.`,
  };
  return texts[state] ?? `Válido até ${day}.`;
}
