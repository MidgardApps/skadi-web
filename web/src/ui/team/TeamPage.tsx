import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { ask } from "../../api/client.ts";
import { FactorAlert } from "../account/FactorNeeded.tsx";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page } from "../parts/Page.tsx";
import { Failure } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { useMe, useTeam } from "../session.tsx";
import { Members } from "./Members.tsx";
import { Sections } from "./Sections.tsx";

/** The people and the sections of a team, the same for everybody. */
export function TeamPage() {
  const { read } = useServices();
  const team = useTeam();
  const owner = useQuery(read.team(team.id)).data?.owner ?? false;
  return (
    <Page
      title={team.name}
      actions={
        <Link to={`/perfil/visibilidade?equipa=${team.id}`} className={buttonClass("quiet")}>
          <ICONS.visible aria-hidden="true" className="size-4" />O que a equipa vê de mim
        </Link>
      }
    >
      <FactorAlert team={team.id} />
      <Sections />
      <Members owner={owner} />
      <Leave owner={owner} />
    </Page>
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
        icon={ICONS.leave}
        busy={leave.busy}
        confirm={`Sair da equipa ${team.name}? As tuas inscrições e partilhas nesta equipa são apagadas.${heir}`}
        onClick={() => leave.act()}
      >
        Sair da equipa
      </Action>
    </div>
  );
}
