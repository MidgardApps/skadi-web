import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import type { Schemas } from "../../api/client.ts";
import { formatKm, formatMetres, formatTime } from "../../format.ts";
import { useServices } from "../context.tsx";
import { AskedMap } from "../parts/AskedMap.tsx";
import { Select } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Facts, Section } from "../parts/Page.tsx";
import { useTeam } from "../session.tsx";

/** The client reads a pair as a list. */
type RaceRun = Omit<Schemas["RaceRunView"], "track"> & { track: number[][] };

/** The courses that members of the league brought from a race. */
export function Courses({ raceId }: { raceId: string }) {
  const { read } = useServices();
  const runs = useQuery(read.raceRuns(useTeam().id, raceId)).data ?? [];
  const [person, setPerson] = useState("");
  const shown = runs.find((run) => run.user_id === person) ?? runs[0];
  return shown ? (
    <Section title="Percurso" icon={ICONS.distance}>
      <div className="max-w-xs">
        <Select
          label="Corrida de"
          value={shown.user_id}
          onChange={(event) => setPerson(event.target.value)}
          options={runs.map((run) => [run.user_id, run.alias] as const)}
        />
      </div>
      <Course run={shown} />
    </Section>
  ) : null;
}

function Course({ run }: { run: RaceRun }) {
  const { alias, track, distance_m, climb_m, seconds } = run;
  const draw = useCallback(
    (maps: typeof import("../../map.ts"), element: HTMLElement) =>
      maps.showCourse(element, track as [number, number][]),
    [track],
  );
  return (
    <>
      <Facts
        rows={[
          ["Distância", formatKm(distance_m / 1000)],
          ["Subida", formatMetres(climb_m)],
          ["Tempo total", formatTime(seconds)],
        ]}
      />
      <AskedMap label={`Percurso de ${alias}`} draw={draw} />
    </>
  );
}
