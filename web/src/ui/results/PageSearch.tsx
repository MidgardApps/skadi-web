/** Let the server read the one page that the athlete gives, and look for the athlete in it. */

import { useQuery } from "@tanstack/react-query";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { CourseFields, readCourse } from "./course.tsx";

type Race = Schemas["RaceView"];

const STATES: Readonly<Record<string, { tone: "info" | "good" | "warn"; text: string }>> = {
  waiting: { tone: "info", text: "A ler a página. Demora até um minuto, e podes sair daqui." },
  found: { tone: "good", text: "Encontrámos-te. Confirma o resultado em cima." },
  not_found: {
    tone: "warn",
    text: "Não estás nesta página com este nome. Vê como o teu nome está escrito, ou escreve o resultado em baixo.",
  },
  refused: {
    tone: "warn",
    text: "O site não deixa ler esta página. Escreve o resultado em baixo.",
  },
  unreadable: {
    tone: "warn",
    text: "Não percebemos a lista desta página. Escreve o resultado em baixo.",
  },
  unreachable: {
    tone: "warn",
    text: "A página não respondeu. Confirma o endereço, tenta mais tarde, ou escreve o resultado em baixo.",
  },
};

export function PageSearch({ race }: { race: Race }) {
  const { read } = useServices();
  const last = useQuery(read.resultPage(useTeam().id, race.id)).data;
  const state = last ? STATES[last.state] : undefined;
  return (
    <Section
      icon={ICONS.search}
      title="Procurar numa página de resultados"
      intro="Dá o endereço da página pública com a lista. Lemos só essa página, e guardamos só a tua linha."
    >
      {state ? <Message tone={state.tone}>{state.text}</Message> : null}
      <Search
        key={last?.address}
        race={race}
        address={last?.address}
        waiting={last?.state === "waiting"}
      />
    </Section>
  );
}

function Search({ race, address, waiting }: { race: Race; address?: string; waiting: boolean }) {
  const { api } = useServices();
  const { id } = useTeam();
  const distances = race.facts.distances ?? [];
  const search = useAction((form: FormData) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/races/{race_id}/results/me/page", {
        params: { path: { team_id: id, race_id: race.id } },
        body: {
          ...readCourse(form, distances),
          address: value(form, "address"),
          name: value(form, "name") || null,
        },
      }),
    ),
  );
  return (
    <Form
      icon={ICONS.search}
      onSubmit={search.act}
      submit="Procurar"
      look="quiet"
      busy={search.busy || waiting}
      error={search.error}
    >
      <Input
        label="Endereço da página"
        name="address"
        type="url"
        pattern="https://.+"
        maxLength={500}
        placeholder="https://"
        required
        defaultValue={address}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <CourseFields distances={distances} type={race.facts.event_type} />
        <NameOnPage />
      </div>
    </Form>
  );
}

/** The name to look for. The names of the profile count when it is empty. */
function NameOnPage() {
  const { read } = useServices();
  const names = useQuery(read.resultNames()).data?.names ?? [];
  const known = names.length > 0;
  return (
    <Input
      label={known ? "Nome na página (opcional)" : "Nome na página"}
      name="name"
      maxLength={120}
      required={!known}
      help={
        known
          ? `Se deixares vazio, procuramos ${names.join(" ou ")}.`
          : "Como está escrito na lista."
      }
    />
  );
}
