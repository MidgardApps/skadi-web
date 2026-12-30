import { useQuery } from "@tanstack/react-query";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page, Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { Boards } from "./Boards.tsx";
import { BringRun } from "./BringRun.tsx";
import { Runs } from "./Runs.tsx";

/** The league of a team. Everybody sees the boards, and whoever wants to takes part. */
export function LeaguePage() {
  const { read } = useServices();
  const league = useQuery(read.league(useTeam().id));
  return (
    <Page title="Liga" intro="Treinos e provas de quem quis entrar." width="wide">
      <Boards />
      <Loaded query={league}>
        {({ joined, consent }) =>
          joined ? (
            <>
              <BringRun />
              <Runs />
              <Leave />
            </>
          ) : (
            <>
              <Join consent={consent} />
              <Runs />
            </>
          )
        }
      </Loaded>
    </Page>
  );
}

function Join({ consent }: { consent: Schemas["Consent"] }) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id } };
  const join = useAction(() =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/league/me", {
        params,
        body: { consent_version: consent.version },
      }),
    ),
  );
  return (
    <Section title="Entrar na liga" icon={ICONS.join}>
      <Form
        onSubmit={() => join.act()}
        submit="Entrar"
        icon={ICONS.join}
        busy={join.busy}
        error={join.error}
      >
        <p className="text-sm text-ink">{consent.text}</p>
        <Check label="Li e aceito" name="accept" required />
      </Form>
    </Section>
  );
}

function Leave() {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id } };
  const leave = useAction(() => ask(api.DELETE("/api/v1/teams/{team_id}/league/me", { params })));
  return (
    <Section
      title="Sair da liga"
      icon={ICONS.leave}
      intro="Apaga já todas as tuas corridas desta equipa. Podes voltar a entrar quando quiseres."
    >
      <Failure text={leave.error} />
      <Action
        look="danger"
        icon={ICONS.remove}
        busy={leave.busy}
        confirm="Sair da liga e apagar todas as tuas corridas?"
        onClick={() => leave.act()}
      >
        Sair e apagar
      </Action>
    </Section>
  );
}
