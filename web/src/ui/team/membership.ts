import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { useTeam } from "../session.tsx";

/** Put somebody into a section, change what they do there, or take them out. */
export function useMembership(sectionId: string) {
  const { api } = useServices();
  const team = useTeam();
  const path = (id: string) => ({
    params: { path: { team_id: team.id, section_id: sectionId, user_id: id } },
  });
  const address = "/api/v1/teams/{team_id}/sections/{section_id}/members/{user_id}";
  const put = useAction(({ id, role }: { id: string; role: Schemas["Role"] }) =>
    ask(api.PUT(address, { ...path(id), body: { role } })),
  );
  const drop = useAction((id: string) => ask(api.DELETE(address, path(id))));
  return { put, drop, busy: put.busy || drop.busy, error: put.error || drop.error };
}
