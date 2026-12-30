import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";

import { ask, type Schemas } from "../../api/client.ts";
import { climbText } from "../../climb.ts";
import { formatKm, formatPace, formatTime, today } from "../../format.ts";
import { OUTCOMES } from "../../labels.ts";
import { safeHref } from "../../urls.ts";
import { useAction, useServices } from "../context.tsx";
import { Courses } from "../league/Courses.tsx";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Page, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { useRaceId } from "../race/RacePage.tsx";
import { useDecidesAny, useMe, useTeam } from "../session.tsx";
import { EntryForm } from "./EntryForm.tsx";
import { PageSearch } from "./PageSearch.tsx";
import { ImportResults } from "./ImportResults.tsx";

type Result = Schemas["ResultView"];

/** The results of the team in one race. */
export function ResultsPage() {
  const { read } = useServices();
  const team = useTeam();
  const raceId = useRaceId();
  const race = useQuery(read.race(team.id, raceId));
  const results = useQuery(read.results(team.id, raceId));
  const season = useQuery(read.seasonRace(team.id, raceId));
  const decides = useDecidesAny(season.data);
  return (
    <Page
      title="Resultados"
      intro={race.data?.facts.name}
      back={{ to: `/equipas/${team.id}/provas/${raceId}`, label: "Prova" }}
    >
      <Loaded query={race}>
        {(found) =>
          found.facts.start_date > today() ? (
            <Empty icon={ICONS.next} title="A prova ainda não aconteceu" />
          ) : (
            <Loaded query={results}>
              {(rows) => (
                <>
                  <Results race={found} rows={rows} decides={decides} />
                  <Courses raceId={raceId} />
                </>
              )}
            </Loaded>
          )
        }
      </Loaded>
    </Page>
  );
}

function Results({
  race,
  rows,
  decides,
}: {
  race: Schemas["RaceView"];
  rows: readonly Result[];
  decides: boolean;
}) {
  const me = useMe();
  const doubtful = rows.filter((row) => !row.confirmed && (decides || row.user_id === me.id));
  const sure = rows.filter((row) => row.confirmed);
  return (
    <>
      {doubtful.length > 0 ? (
        <Section
          icon={ICONS.maybe}
          title="Por confirmar"
          intro="Estas linhas parecem ser da equipa, mas o nome não é igual."
        >
          <ul className="divide-y divide-line">
            {doubtful.map((row) => (
              <ResultRow key={row.id} row={row} type={race.facts.event_type} decides={decides} />
            ))}
          </ul>
        </Section>
      ) : null}
      {sure.length > 0 ? (
        <Section icon={ICONS.medal} title="Resultados da equipa">
          <ul className="divide-y divide-line">
            {sure.map((row) => (
              <ResultRow key={row.id} row={row} type={race.facts.event_type} decides={decides} />
            ))}
          </ul>
        </Section>
      ) : (
        <Empty icon={ICONS.medal} title="Ainda não há resultados" />
      )}
      {rows.some((row) => row.user_id === me.id) ? null : <PageSearch race={race} />}
      <EntryForm
        key={rows.find((row) => row.user_id === me.id)?.id}
        race={race}
        own={rows.find((row) => row.user_id === me.id)}
      />
      {decides ? <ImportResults race={race} /> : null}
    </>
  );
}

function ranks(row: Result): string {
  const places = [
    row.overall_rank
      ? `${row.overall_rank}.º${row.finishers ? ` de ${row.finishers}` : " da geral"}`
      : "",
    row.gender_rank ? `${row.gender_rank}.º do género` : "",
    row.category_rank
      ? `${row.category_rank}.º ${row.category ? `em ${row.category}` : "do escalão"}`
      : "",
  ];
  return places.filter(Boolean).join(" · ");
}

function ResultRow({
  row,
  type,
  decides,
}: {
  row: Result;
  type: string | undefined;
  decides: boolean;
}) {
  const mine = useMe().id === row.user_id;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <div className="min-w-0 space-y-0.5">
        <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
          {row.alias}
          {row.outcome === "finished" ? null : <Badge tone="warn">{OUTCOMES[row.outcome]}</Badge>}
        </p>
        <p className="text-soft">
          {[
            row.distance_name,
            formatKm(row.distance_km),
            climbText(row.elevation_gain_m, type),
            ranks(row),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <Proof row={row} />
      </div>
      {row.seconds ? (
        <p className="text-right font-semibold text-ink tabular-nums">
          {formatTime(row.seconds)}
          <span className="block text-xs font-normal text-soft">
            {formatPace(row.seconds / row.distance_km)}
          </span>
        </p>
      ) : null}
      {mine || decides ? <ResultActions row={row} /> : null}
    </li>
  );
}

/** The page that the athlete gave. The name of the site says where it leads. */
function Proof({ row }: { row: Result }) {
  const href = safeHref(row.link);
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Resultado de ${row.alias} em ${new URL(href).host}, noutra janela`}
      className="inline-flex min-h-6 items-center gap-1 break-all text-link underline"
    >
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
      {new URL(href).host}
    </a>
  ) : null;
}

function ResultActions({ row }: { row: Result }) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id, result_id: row.id } };
  const confirm = useAction(() =>
    ask(api.POST("/api/v1/teams/{team_id}/results/{result_id}/confirm", { params })),
  );
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/results/{result_id}", { params })),
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {row.confirmed ? null : (
        <Action
          icon={ICONS.check}
          busy={confirm.busy}
          label={`Está certo: o resultado de ${row.alias}`}
          onClick={() => confirm.act()}
        >
          Está certo
        </Action>
      )}
      <Action
        look="link"
        busy={remove.busy}
        confirm={`Apagar o resultado de ${row.alias}?`}
        label={`${row.confirmed ? "Apagar" : "Não é"}: o resultado de ${row.alias}`}
        onClick={() => remove.act()}
      >
        {row.confirmed ? "Apagar" : "Não é"}
      </Action>
      <Failure text={confirm.error || remove.error} />
    </div>
  );
}
