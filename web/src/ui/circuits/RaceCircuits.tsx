import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, TextArea, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";
import { sectionOf, useDecides, useTeam } from "../session.tsx";

const MOST = 6;

/** The circuits that a race counts for. Whoever decides about the race can add some. */
export function RaceCircuits({
  raceId,
  entry,
}: {
  raceId: string;
  entry: Schemas["SeasonRace"] | null;
}) {
  const { read } = useServices();
  const team = useTeam();
  const decides = useDecides(sectionOf(entry));
  const found = useQuery(read.raceCircuits(team.id, raceId)).data;
  const [editing, setEditing] = useState(false);
  if (!found) {
    return null;
  }
  const names = [...found.calendar, ...found.team];
  if (names.length === 0 && !decides) {
    return null;
  }
  return (
    <Section icon={ICONS.distance} title="Circuitos">
      {names.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {names.map((name) => (
            <li key={name}>
              <Link
                to={`/equipas/${team.id}/circuitos?nome=${encodeURIComponent(name)}`}
                className={buttonClass("quiet")}
              >
                {name}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-soft">O calendário não junta esta prova a nenhum circuito.</p>
      )}
      {editing ? (
        <Editor raceId={raceId} names={found.team} onDone={() => setEditing(false)} />
      ) : null}
      {decides && !editing ? (
        <Action icon={ICONS.edit} onClick={() => setEditing(true)}>
          Mudar os circuitos da equipa
        </Action>
      ) : null}
    </Section>
  );
}

function readNames(text: string): string[] {
  const names = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (names.length > MOST) {
    throw new Error(`Uma prova pode ter no máximo ${MOST} circuitos da equipa.`);
  }
  return names;
}

function Editor({
  raceId,
  names,
  onDone,
}: {
  raceId: string;
  names: readonly string[];
  onDone: () => void;
}) {
  const { api } = useServices();
  const path = { team_id: useTeam().id, race_id: raceId };
  const save = useAction(
    async (form: FormData) =>
      ask(
        api.PUT("/api/v1/teams/{team_id}/races/{race_id}/circuits", {
          params: { path },
          body: { names: readNames(value(form, "names")) },
        }),
      ),
    onDone,
  );
  return (
    <Form
      icon={ICONS.save}
      onSubmit={save.act}
      submit="Guardar"
      busy={save.busy}
      error={save.error}
      extra={<Action onClick={onDone}>Cancelar</Action>}
    >
      <TextArea
        label="Circuitos da equipa"
        name="names"
        defaultValue={names.join("\n")}
        help="Um por linha. Os do calendário ficam sempre."
      />
    </Form>
  );
}
