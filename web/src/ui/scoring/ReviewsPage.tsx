import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { formatRaceDay } from "../../format.ts";
import { count } from "../../labels.ts";
import { racePage } from "../../urls.ts";
import { useServices } from "../context.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { PANEL } from "../parts/styles.ts";
import { useYear, YearSwitch } from "../parts/Year.tsx";
import { Stars } from "../race/Ratings.tsx";
import { SectionBadge } from "../race/SectionBadge.tsx";
import { useTeam } from "../session.tsx";

/** What the runners said about the races of a year, the most wanted first. */
export function ReviewsPage() {
  const { read } = useServices();
  const { id } = useTeam();
  const query = useQuery(read.reviews(id, useYear()));
  return (
    <Page
      title="Para a próxima época"
      back={{ to: `/equipas/${id}/gerir/provas`, label: "Provas" }}
      intro="Quem fez cada prova diz se voltava e dá-lhe uma nota. As mais queridas vêm primeiro, e contam para a pontuação da próxima edição."
      actions={<YearSwitch />}
    >
      <Loaded query={query}>
        {(rows) =>
          rows.length > 0 ? (
            <ul className="space-y-3">
              {rows.map((row) => (
                <Review key={row.entry_id} row={row} />
              ))}
            </ul>
          ) : (
            <Empty title="Sem provas feitas neste ano" icon={ICONS.again} />
          )
        }
      </Loaded>
    </Page>
  );
}

const PARTS = [
  ["yes", "Sim", "bg-accent"],
  ["maybe", "Talvez", "bg-accent/45"],
  ["no", "Não", "bg-edge"],
] as const;

function Review({ row }: { row: Schemas["Review"] }) {
  const answers = row.yes + row.maybe + row.no;
  return (
    <li className={`${PANEL} space-y-3 p-4 text-sm`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-semibold break-words">
            <Link
              to={racePage(useTeam().id, row.race_id, row.section_id)}
              className="text-ink underline-offset-4 hover:underline"
            >
              {row.name}
            </Link>
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-soft">
            {formatRaceDay(row.start_date)}
            <SectionBadge id={row.section_id} />
          </p>
        </div>
        {row.average === null ? null : <Stars mark={row.average} />}
      </div>
      {answers > 0 ? (
        <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full">
          {PARTS.map(([key, , colour]) =>
            row[key] > 0 ? (
              <span key={key} className={colour} style={{ flexGrow: row[key] }} />
            ) : null,
          )}
        </div>
      ) : null}
      <p className="text-soft">
        {answers > 0
          ? `Voltavam: ${PARTS.map(([key, label]) => `${label} ${row[key]}`).join(" · ")}. `
          : ""}
        Responderam {answers} de {count(row.runners, "atleta", "atletas")}.
      </p>
    </li>
  );
}
