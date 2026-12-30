import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { Schemas } from "../../api/client.ts";
import { count, ROLES, sectionKind } from "../../labels.ts";
import { useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useMe, useTeam } from "../session.tsx";
import { useMembership } from "./membership.ts";

type TeamSection = Schemas["SectionView"];

/** The sections of the team. Everybody chooses where they belong. */
export function Sections() {
  const { read } = useServices();
  const query = useQuery(read.sections(useTeam().id));
  return (
    <Loaded query={query}>
      {(rows) =>
        rows.length > 0 ? (
          <Section
            title="Secções"
            icon={ICONS.section}
            intro="Entra nas secções em que corres. Votas nas provas delas e podes inscrever-te."
          >
            <ul className="divide-y divide-line">
              {rows.map((row) => (
                <Row key={row.id} row={row} />
              ))}
            </ul>
          </Section>
        ) : null
      }
    </Loaded>
  );
}

function Row({ row }: { row: TeamSection }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="space-y-3 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium break-words text-ink">
            {row.name}
            <Badge>{sectionKind(row.kind)}</Badge>
            {row.role ? <Badge tone="info">{ROLES[row.role] ?? row.role}</Badge> : null}
          </p>
          <p className="text-soft">{count(row.members, "pessoa", "pessoas")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Fechar" : "Ver"} as pessoas da secção ${row.name}`}
            onClick={() => setOpen(!open)}
            className="inline-flex min-h-11 items-center px-2 font-semibold text-link underline-offset-4 hover:underline"
          >
            {open ? "Fechar" : "Ver"}
          </button>
          <Membership row={row} />
        </div>
      </div>
      {open ? <People row={row} /> : null}
    </li>
  );
}

function Membership({ row }: { row: TeamSection }) {
  const me = useMe().id;
  const { put, drop, busy, error } = useMembership(row.id);
  return (
    <>
      {row.role ? (
        <Action
          icon={ICONS.leave}
          busy={busy}
          label={`Sair da secção ${row.name}`}
          confirm={row.role === "admin" ? "Deixas de administrar esta secção. Sair?" : undefined}
          onClick={() => drop.act(me)}
        >
          Sair
        </Action>
      ) : (
        <Action
          icon={ICONS.join}
          busy={busy}
          label={`Entrar na secção ${row.name}`}
          onClick={() => put.act({ id: me, role: "athlete" })}
        >
          Entrar
        </Action>
      )}
      <Failure text={error} />
    </>
  );
}

function People({ row }: { row: TeamSection }) {
  const { read } = useServices();
  const query = useQuery(read.sectionMembers(useTeam().id, row.id));
  return (
    <div className="rounded-lg bg-muted p-3">
      <Loaded query={query}>
        {(people) =>
          people.length > 0 ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {people.map((person) => (
                <li key={person.user_id} className="flex items-center gap-2 text-ink">
                  {person.alias}
                  {person.role === "admin" ? <Badge tone="info">{ROLES.admin}</Badge> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-soft">Ainda ninguém.</p>
          )
        }
      </Loaded>
    </div>
  );
}
