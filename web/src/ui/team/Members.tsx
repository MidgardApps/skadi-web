import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { ROLES } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Proof, useFactorOn, useProve } from "../account/Proof.tsx";
import { Action, Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useMe, useTeam } from "../session.tsx";
import { Face } from "./Face.tsx";

type Member = Schemas["MemberView"];

/** The people of the team, with the names and photos that they chose to show. */
export function Members({
  owner,
  decides = false,
}: {
  /** Whether this account owns the team. */
  owner: boolean;
  /** Whether to offer what an admin of the team decides about others. */
  decides?: boolean;
}) {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.members(team.id));
  const shown = useQuery(read.profiles(team.id)).data ?? [];
  return (
    <Section title="Pessoas" icon={ICONS.team}>
      <Loaded query={query}>
        {(members) => (
          <ul className="divide-y divide-line">
            {members.map((member) => (
              <Row
                key={member.user_id}
                member={member}
                profile={shown.find((row) => row.user_id === member.user_id)}
                owner={owner}
                decides={decides}
              />
            ))}
          </ul>
        )}
      </Loaded>
    </Section>
  );
}

function Row({
  member,
  profile,
  owner,
  decides,
}: {
  member: Member;
  profile?: Schemas["ProfileView"];
  owner: boolean;
  decides: boolean;
}) {
  const team = useTeam().id;
  const other = useMe().id !== member.user_id;
  // Only the owner decides about another admin.
  const changes = decides && other && (owner || member.role !== "admin");
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <div className="flex min-w-0 items-center gap-3">
        <Face team={team} alias={member.alias} profile={profile} />
        <div className="min-w-0">
          <Title member={member} />
          {profile ? <p className="break-words text-ink">{profile.name}</p> : null}
          {member.email ? <p className="break-all text-soft">{member.email}</p> : null}
        </div>
      </div>
      {changes ? <MemberActions member={member} /> : null}
    </li>
  );
}

function Title({ member }: { member: Member }) {
  return (
    <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
      {member.alias}
      {member.owner ? <Badge tone="special">Dono da equipa</Badge> : null}
      {member.role === "admin" ? <Badge tone="info">{ROLES.admin}</Badge> : null}
    </p>
  );
}

const ROLE_ACTIONS = {
  admin: {
    role: "athlete",
    text: "Passar a atleta",
    label: "Passar a atleta",
    confirm: "Retirar a administração? A equipa vai precisar de uma chave nova.",
  },
  athlete: {
    role: "admin",
    text: "Dar administração",
    label: "Dar administração",
    confirm: undefined,
  },
} as const;

function MemberActions({ member }: { member: Member }) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id, user_id: member.user_id } };
  const { role, text, label, confirm } = ROLE_ACTIONS[member.role as keyof typeof ROLE_ACTIONS];
  const change = useAction(() =>
    ask(api.PUT("/api/v1/teams/{team_id}/members/{user_id}", { params, body: { role } })),
  );
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/members/{user_id}", { params })),
  );
  return (
    <div className="flex flex-wrap gap-2">
      {member.role === "admin" ? <PassOn member={member} /> : null}
      <Action
        icon={ICONS.people}
        busy={change.busy}
        confirm={confirm}
        onClick={() => change.act()}
        label={`${label}: ${member.alias}`}
      >
        {text}
      </Action>
      <Action
        look="danger"
        icon={ICONS.remove}
        busy={remove.busy}
        confirm={`Remover ${member.alias} da equipa?`}
        onClick={() => remove.act()}
        label={`Remover ${member.alias}`}
      >
        Remover
      </Action>
      <Failure text={change.error || remove.error} />
    </div>
  );
}

/** Give the team to another admin. Only the owner sees actions on an admin. */
function PassOn({ member }: { member: Member }) {
  const { api } = useServices();
  const { id } = useTeam();
  const guarded = useFactorOn();
  const [asking, setAsking] = useState(false);
  const prove = useProve();
  // Without a second factor there is no form, and nothing to prove.
  const pass = useAction(async (form: FormData | null) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/owner", {
        params: { path: { team_id: id } },
        body: { user_id: member.user_id, ...(form ? await prove(form) : {}) },
      }),
    ),
  );
  const label = `Passar a equipa a ${member.alias}`;
  const warning = "Deixas de ser o dono, e continuas na administração.";
  if (asking) {
    return (
      <div className="w-full">
        <Form
          onSubmit={pass.act}
          submit={label}
          busy={pass.busy}
          error={pass.error}
          look="danger"
          extra={<Action onClick={() => setAsking(false)}>Cancelar</Action>}
        >
          <p className="text-soft">{warning}</p>
          <Proof />
        </Form>
      </div>
    );
  }
  return (
    <>
      <Action
        icon={ICONS.send}
        busy={pass.busy}
        confirm={guarded ? undefined : `${label}? ${warning}`}
        onClick={() => (guarded ? setAsking(true) : pass.act(null))}
        label={label}
      >
        Passar a equipa
      </Action>
      <Failure text={pass.error} />
    </>
  );
}
