import { ask } from "../../api/client.ts";
import type { Scoring } from "../../ranking.ts";
import { useAction, useServices } from "../context.tsx";
import { useTeam } from "../session.tsx";

/** Store the criteria of the team, or of one of its sections. */
export function useSaveScoring(sectionId: string | undefined) {
  const { api } = useServices();
  const { id } = useTeam();
  return useAction((body: Scoring) =>
    ask(
      sectionId
        ? api.PUT("/api/v1/teams/{team_id}/sections/{section_id}/scoring", {
            params: { path: { team_id: id, section_id: sectionId } },
            body,
          })
        : api.PUT("/api/v1/teams/{team_id}/scoring", { params: { path: { team_id: id } }, body }),
    ),
  );
}
