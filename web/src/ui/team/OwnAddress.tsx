import { useQuery } from "@tanstack/react-query";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import type { OwnTeam } from "./OwnProfile.tsx";

/** Where a member decides whether the admins of the team see their address. */
export function OwnAddress({ team: { id, name } }: { team: OwnTeam }) {
  const { read } = useServices();
  const { email } = useMe();
  const query = useQuery(read.address(id));
  return (
    <Section
      title="O meu e-mail"
      icon={ICONS.invitation}
      intro={`Só se quiseres. Os administradores da equipa ${name} só veem ${email} se o mostrares.`}
    >
      <Loaded query={query}>
        {({ shown, consent }) =>
          shown ? <Shown team={id} /> : <Show team={id} consent={consent} />
        }
      </Loaded>
    </Section>
  );
}

function Shown({ team }: { team: string }) {
  const { api } = useServices();
  const params = { path: { team_id: team } };
  const hide = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/profiles/me/address", { params })),
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-ink">Os administradores veem o teu e-mail.</p>
      <Action icon={ICONS.hidden} look="danger" busy={hide.busy} onClick={() => hide.act()}>
        Esconder o e-mail
      </Action>
      <Failure text={hide.error} />
    </div>
  );
}

function Show({ team, consent }: { team: string; consent: Schemas["Consent"] }) {
  const { api } = useServices();
  const params = { path: { team_id: team } };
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
      icon={ICONS.visible}
      busy={show.busy}
      error={show.error}
      look="quiet"
    >
      <p className="text-sm text-ink">{consent.text}</p>
      <Check label="Li e aceito mostrar o e-mail" name="accept" required />
    </Form>
  );
}
