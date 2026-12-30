import { useQuery } from "@tanstack/react-query";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Page } from "../parts/Page.tsx";
import { useTeam } from "../session.tsx";
import { Members } from "../team/Members.tsx";
import { AddAdmin } from "./AddAdmin.tsx";

/** Everybody in the team, and what they may do. Only for its admins. */
export function PeoplePage() {
  const { api, read } = useServices();
  const { id } = useTeam();
  const owner = useQuery(read.team(id)).data?.owner ?? false;
  const members = useQuery(read.members(id)).data ?? [];
  const promote = useAction((userId: string) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/members/{user_id}", {
        params: { path: { team_id: id, user_id: userId } },
        body: { role: "admin" },
      }),
    ),
  );
  const athletes = members.filter((member) => member.role !== "admin");
  return (
    <Page title="Pessoas" intro="Quem administra a equipa decide sobre todas as secções.">
      <AddAdmin
        key={athletes.length}
        people={athletes}
        busy={promote.busy}
        error={promote.error}
        onChoose={promote.act}
      />
      <Members owner={owner} decides />
    </Page>
  );
}
