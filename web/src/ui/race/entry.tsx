/** The place of a race in the season. Two sections of a team can each have their own one. */

import { useQuery } from "@tanstack/react-query";

import type { Schemas } from "../../api/client.ts";
import { useServices } from "../context.tsx";
import { Choices } from "../parts/Choices.tsx";
import { useParam } from "../parts/useParam.ts";
import { useTeam } from "../session.tsx";

type Entry = Schemas["SeasonRace"];

/**
 * Read the entry of the section in the address. Without one, or when that section has not chosen the
 * race, the server picks: where the member goes, and then a section of the member.
 */
export function useEntry(raceId: string) {
  const { read } = useServices();
  const team = useTeam();
  const [section] = useParam("seccao");
  const first = useQuery(read.seasonRace(team.id, raceId));
  const found = first.data?.entries.find((row) => section !== "" && row.section_id === section);
  const other = found && found.id !== first.data?.entry_id ? found.id : undefined;
  const second = useQuery({
    ...read.seasonRace(team.id, raceId, other),
    enabled: other !== undefined,
  });
  return other === undefined ? first : second;
}

/** Choose the section, when more than one goes to the race. */
export function EntryChoice({ entry }: { entry: Entry | null | undefined }) {
  const { read } = useServices();
  const [, choose] = useParam("seccao");
  const names = useQuery(read.sections(useTeam().id)).data ?? [];
  const ids = new Set(entry?.entries.map((row) => row.section_id));
  return entry && ids.size > 1 ? (
    <Choices
      label="Secção desta prova"
      options={names
        .filter((row) => ids.has(row.id))
        .map((row) => ({ value: row.id, label: row.name }))}
      value={entry.terms.section_id ?? ""}
      onChange={choose}
    />
  ) : null;
}
