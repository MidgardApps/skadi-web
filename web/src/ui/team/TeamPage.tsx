import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay } from "../../format.ts";
import { ROLES } from "../../labels.ts";
import { FactorAlert } from "../account/FactorNeeded.tsx";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, numeric, Select, value } from "../parts/Form.tsx";
import { Page, Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { useLeads, useMe, useTeam } from "../session.tsx";
import { Members } from "./Members.tsx";
import { OwnerPanel } from "./OwnerPanel.tsx";
import { OwnAddress } from "./OwnAddress.tsx";
import { OwnProfile } from "./OwnProfile.tsx";
import { Sections } from "./Sections.tsx";
import { TeamKeyPanel } from "./TeamKeyPanel.tsx";

/** The people of a team, and for admins its settings. */
export function TeamPage() {
  const { read } = useServices();
  const team = useTeam();
  const owner = useQuery(read.team(team.id)).data?.owner ?? false;
  return (
    <Page title={team.name} actions={<AdminLinks />}>
      <FactorAlert team={team.id} />
      <Members owner={owner} />
      <Sections />
      <OwnProfile />
      <OwnAddress />
      {team.admin ? (
        <>
          <Invitations />
          <TeamKeyPanel />
          <Settings />
        </>
      ) : null}
      <Leave owner={owner} />
      {owner ? <OwnerPanel /> : null}
    </Page>
  );
}

function AdminLinks() {
  const team = useTeam();
  const leads = useLeads();
  const here = `/equipas/${team.id}`;
  return (
    <>
      {team.admin || leads.length > 0 ? (
        <Link to={`${here}/orcamento`} className={buttonClass("quiet")}>
          Orçamento
        </Link>
      ) : null}
      {team.admin ? (
        <>
          <Link to={`${here}/reembolsos`} className={buttonClass("quiet")}>
            Reembolsos
          </Link>
          <Link to={`${here}/historico`} className={buttonClass("quiet")}>
            Histórico
          </Link>
          <Link to={`${here}/pontuacao`} className={buttonClass("quiet")}>
            Pontuação
          </Link>
        </>
      ) : null}
    </>
  );
}

function Invitations() {
  const { api, read } = useServices();
  const team = useTeam();
  const path = { team_id: team.id };
  const query = useQuery(read.invitations(team.id));
  const send = (email: string, role: string) =>
    ask(
      api.POST("/api/v1/teams/{team_id}/invitations", {
        params: { path },
        body: { email, role: role as Schemas["Role"] },
      }),
    );
  const invite = useAction((form: FormData) => send(value(form, "email"), value(form, "role")));
  // A new invitation takes the place of the old one, and the old link stops working.
  const again = useAction((row: Schemas["InvitationView"]) => send(row.email, row.role));
  const cancel = useAction((id: string) =>
    ask(
      api.DELETE("/api/v1/teams/{team_id}/invitations/{invitation_id}", {
        params: { path: { ...path, invitation_id: id } },
      }),
    ),
  );
  return (
    <Section title="Convites">
      {invite.done ? <Message tone="good">O convite já vai a caminho.</Message> : null}
      <Form onSubmit={invite.act} submit="Convidar" busy={invite.busy} error={invite.error}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="E-mail" name="email" type="email" required />
          <Select
            label="Papel"
            name="role"
            defaultValue="athlete"
            options={[
              ["athlete", "Atleta"],
              ["admin", "Administração"],
            ]}
          />
        </div>
      </Form>
      <Failure text={cancel.error} />
      <Failure text={again.error} />
      <Loaded query={query}>
        {(rows) => (
          <ul className="divide-y divide-line text-sm">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="break-all text-ink">
                  {row.email}
                  <span className="block text-xs text-soft">
                    {ROLES[row.role]}. {mailState(row)}
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {row.state === "sending" ? null : (
                    <Action
                      busy={again.busy}
                      onClick={() => again.act(row)}
                      label={`Enviar de novo o convite de ${row.email}`}
                    >
                      Enviar de novo
                    </Action>
                  )}
                  <Action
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
        )}
      </Loaded>
    </Section>
  );
}

/** What happened to the mail of an invitation. A state that this version does not know says the least. */
function mailState({ state, expires_at }: Schemas["InvitationView"]): string {
  const day = formatDay(expires_at);
  const texts: Record<string, string> = {
    sending: "O e-mail ainda não saiu.",
    sent: `E-mail enviado, válido até ${day}.`,
    failed: "O e-mail falhou. Confirma o endereço e envia de novo.",
    expired: `Expirou a ${day}.`,
  };
  return texts[state] ?? `Válido até ${day}.`;
}

function Settings() {
  const { api, read } = useServices();
  const id = useTeam().id;
  const query = useQuery(read.team(id));
  const save = useAction((form: FormData) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}", {
        params: { path: { team_id: id } },
        body: {
          name: value(form, "name"),
          home_label: value(form, "home_label"),
          home_lat: numeric(form, "home_lat") ?? 0,
          home_lon: numeric(form, "home_lon") ?? 0,
        },
      }),
    ),
  );
  return (
    <Section
      title="Definições"
      intro="As distâncias às provas contam-se a partir da base da equipa."
    >
      <Loaded query={query}>
        {(team) => (
          <Form
            onSubmit={save.act}
            submit="Guardar"
            busy={save.busy}
            error={save.error}
            look="quiet"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nome" name="name" defaultValue={team.name} required maxLength={80} />
              <Input
                label="Local da base"
                name="home_label"
                defaultValue={team.home_label}
                required
                maxLength={80}
              />
              <Input
                label="Latitude"
                name="home_lat"
                inputMode="decimal"
                defaultValue={team.home_lat}
                required
              />
              <Input
                label="Longitude"
                name="home_lon"
                inputMode="decimal"
                defaultValue={team.home_lon}
                required
              />
            </div>
          </Form>
        )}
      </Loaded>
    </Section>
  );
}

function Leave({ owner }: { owner: boolean }) {
  const { api } = useServices();
  const navigate = useNavigate();
  const team = useTeam();
  const path = { team_id: team.id, user_id: useMe().id };
  const leave = useAction(
    () => ask(api.DELETE("/api/v1/teams/{team_id}/members/{user_id}", { params: { path } })),
    () => void navigate("/"),
  );
  const heir = owner ? " A equipa passa para o administrador mais antigo." : "";
  return (
    <div className="space-y-2">
      <Failure text={leave.error} />
      <Action
        look="danger"
        busy={leave.busy}
        confirm={`Sair da equipa ${team.name}? As tuas inscrições e partilhas nesta equipa são apagadas.${heir}`}
        onClick={() => leave.act()}
      >
        Sair da equipa
      </Action>
    </div>
  );
}
