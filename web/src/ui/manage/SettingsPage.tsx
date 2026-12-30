import { useQuery } from "@tanstack/react-query";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, numeric, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page, Section } from "../parts/Page.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { OwnerPanel } from "../team/OwnerPanel.tsx";
import { TeamKeyPanel } from "../team/TeamKeyPanel.tsx";

/** The name, the home, and the key of the team. */
export function SettingsPage() {
  const { read } = useServices();
  const owner = useQuery(read.team(useTeam().id)).data?.owner ?? false;
  return (
    <Page title="Definições">
      <Home />
      <TeamKeyPanel />
      {owner ? <OwnerPanel /> : null}
    </Page>
  );
}

function Home() {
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
      title="Nome e base"
      icon={ICONS.district}
      intro="As distâncias às provas contam-se a partir da base da equipa."
    >
      {save.done ? <Message tone="good">Definições guardadas.</Message> : null}
      <Loaded query={query}>
        {(team) => (
          <Form
            onSubmit={save.act}
            submit="Guardar"
            icon={ICONS.save}
            busy={save.busy}
            error={save.error}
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
