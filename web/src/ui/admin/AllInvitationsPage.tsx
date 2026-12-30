import { useQuery } from "@tanstack/react-query";

import { useServices } from "../context.tsx";
import { mailState } from "../manage/invite.ts";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";

const PROBLEMS = ["failed", "expired"];

/** The invitations into every team that nobody accepted yet. The team sends them again. */
export function AllInvitationsPage() {
  const { read } = useServices();
  const query = useQuery(read.allInvitations());
  return (
    <Section
      title="Convites por aceitar"
      icon={ICONS.mail}
      intro="De todas as equipas. Quem administra a equipa pode enviar de novo ou cancelar."
    >
      <Loaded query={query}>
        {(rows) =>
          rows.length > 0 ? (
            <ul className="divide-y divide-line text-sm">
              {rows.map((row) => (
                <li key={row.id} className="space-y-0.5 py-2">
                  <p className="flex flex-wrap items-center gap-1.5 break-all text-ink">
                    {row.email}
                    {PROBLEMS.includes(row.state) ? <Badge tone="warn">Com problema</Badge> : null}
                  </p>
                  <p className="text-xs text-soft">
                    {row.team}, {row.role === "admin" ? "administração" : "atleta"}.{" "}
                    {mailState(row)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Sem convites por aceitar" icon={ICONS.mail} />
          )
        }
      </Loaded>
    </Section>
  );
}
