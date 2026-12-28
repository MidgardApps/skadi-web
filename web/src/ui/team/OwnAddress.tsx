import { useQuery } from "@tanstack/react-query";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useMe, useTeam } from "../session.tsx";

/** Where a member decides whether the admins of the team see their address. */
export function OwnAddress() {
  const { read } = useServices();
  const { id, name } = useTeam();
  const { email } = useMe();
  const query = useQuery(read.address(id));
  return (
    <Section
      title="O meu e-mail"
      intro={`Só se quiseres. Os administradores da equipa ${name} só veem ${email} se o mostrares.`}
    >
      <Loaded query={query}>
        {({ shown, consent }) => (shown ? <Shown /> : <Show consent={consent} />)}
      </Loaded>
    </Section>
  );
}

function Shown() {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id } };
  const hide = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/profiles/me/address", { params })),
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-ink">Os administradores veem o teu e-mail.</p>
      <Action look="danger" busy={hide.busy} onClick={() => hide.act()}>
        Esconder o e-mail
      </Action>
      <Failure text={hide.error} />
    </div>
  );
}

function Show({ consent }: { consent: Schemas["Consent"] }) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id } };
  const show = useAction(() =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/profiles/me/address", {
        params,
        body: { consent_version: consent.version },
      }),
    ),
  );
  return (
    <Form
      onSubmit={() => show.act()}
      submit="Mostrar aos administradores"
      busy={show.busy}
      error={show.error}
      look="quiet"
    >
      <p className="max-w-prose text-sm text-ink">{consent.text}</p>
      <Check label="Li e aceito mostrar o e-mail" name="accept" required />
    </Form>
  );
}
