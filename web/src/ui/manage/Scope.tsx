/** The part of the team that a page is about: the whole team, or one section. */

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { useServices } from "../context.tsx";
import { Choices } from "../parts/Choices.tsx";
import { ICONS } from "../parts/icons.ts";
import { Loaded } from "../parts/States.tsx";
import { useParam } from "../parts/useParam.ts";
import { useLeads, useTeam } from "../session.tsx";

export interface Scope {
  /** The section, or nothing for the whole team. */
  id: string | undefined;
  name: string;
}

/** Show the content for one part of the team, and tabs when the account runs more than one. */
export function InScope({ children }: { children: (scope: Scope) => ReactNode }) {
  const { read } = useServices();
  const team = useTeam();
  const leads = useLeads();
  const [chosen, choose] = useParam("seccao");
  const query = useQuery(read.sections(team.id));
  return (
    <Loaded query={query}>
      {(rows) => {
        const own = rows.filter((row) => team.admin || leads.includes(row.id));
        const parts: Scope[] = [
          ...(team.admin ? [{ id: undefined, name: "Toda a equipa" }] : []),
          ...own.map(({ id, name }) => ({ id, name })),
        ];
        // An address can name a section that is gone, or one that this account does not run.
        const part = parts.find((item) => item.id === chosen) ?? parts[0];
        return part ? (
          <>
            {parts.length > 1 ? (
              <Choices
                label="Parte da equipa"
                options={parts.map((item) => ({
                  value: item.id ?? "",
                  label: item.name,
                  icon: item.id ? ICONS.section : ICONS.team,
                }))}
                value={part.id ?? ""}
                onChange={choose}
              />
            ) : null}
            {children(part)}
          </>
        ) : null;
      }}
    </Loaded>
  );
}
