import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { needsData, STEPS, type Step } from "../../enrollments.ts";
import { formatCents } from "../../format.ts";
import { count } from "../../labels.ts";
import { racePage } from "../../urls.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Facts, Page, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { distanceName } from "../race/Distances.tsx";
import { EntryChoice, useEntry } from "../race/entry.tsx";
import { useRaceId } from "../race/RacePage.tsx";
import { sectionOf, useTeam } from "../session.tsx";
import { AskData } from "./AskData.tsx";
import { EnrollmentRow } from "./EnrollmentRow.tsx";
import { SharedData } from "./SharedData.tsx";

type Enrollment = Schemas["EnrollmentView"];
type Entry = Schemas["SeasonRace"];

/** Where an admin takes the enrollments of a race from interest to bib number. */
export function EnrollmentsPage() {
  const { read } = useServices();
  const team = useTeam();
  const raceId = useRaceId();
  const race = useQuery(read.race(team.id, raceId));
  const season = useEntry(raceId);
  return (
    <Page
      title="Inscrições"
      width="wide"
      intro={race.data?.facts.name}
      back={{ to: racePage(team.id, raceId, sectionOf(season.data)), label: "Prova" }}
    >
      <EntryChoice entry={season.data} />
      <Loaded query={season}>
        {(entry) =>
          entry ? (
            <OfEntry key={entry.entry_id} entry={entry} facts={race.data?.facts ?? {}} />
          ) : (
            <Empty icon={ICONS.team} title="Esta prova não está na época" />
          )
        }
      </Loaded>
    </Page>
  );
}

/** The enrollments of the whole team, or of one section. */
function OfEntry({ entry, facts }: { entry: Entry; facts: Facts }) {
  const { read } = useServices();
  const query = useQuery(read.enrollments(useTeam().id, entry.race_id, entry.entry_id));
  return (
    <Loaded query={query}>
      {(rows) =>
        rows.length > 0 ? (
          <Enrollments rows={rows} entry={entry} facts={facts} />
        ) : (
          <Empty icon={ICONS.team} title="Ainda ninguém se inscreveu">
            <p>Os atletas inscrevem-se na página da prova.</p>
          </Empty>
        )
      }
    </Loaded>
  );
}

type Facts = Partial<Schemas["RaceView"]["facts"]>;

function Enrollments({
  rows,
  entry,
  facts,
}: {
  rows: readonly Enrollment[];
  entry: Entry;
  facts: Facts;
}) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const chosen = rows.filter((row) => picked.has(row.id));
  const pick = (id: string, on: boolean) =>
    setPicked(new Set(on ? [...picked, id] : [...picked].filter((item) => item !== id)));
  const all = chosen.length === rows.length;
  return (
    <>
      <Totals rows={rows} />
      <Section icon={ICONS.team} title="Atletas">
        <Check
          label={all ? "Desmarcar todos" : "Escolher todos"}
          checked={all}
          onChange={() => setPicked(new Set(all ? [] : rows.map((row) => row.id)))}
        />
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <EnrollmentRow
              key={row.id}
              row={row}
              distance={distanceName(facts, row)}
              picked={picked.has(row.id)}
              onPick={(on) => pick(row.id, on)}
            />
          ))}
        </ul>
        <Steps chosen={chosen} />
      </Section>
      <PersonalData
        entry={entry}
        asked={chosen.filter(needsData)}
        shared={rows.filter((row) => row.data === "ready")}
      />
    </>
  );
}

/** Ask for data and open it. An admin of a section does both only when the section has its own key. */
function PersonalData({
  entry,
  asked,
  shared,
}: {
  entry: Entry;
  asked: readonly Enrollment[];
  shared: readonly Enrollment[];
}) {
  const team = useTeam();
  const section = sectionOf(entry);
  if (!team.admin && entry.key_section_id === null) {
    return (
      <Section icon={ICONS.data} title="Dados pessoais">
        <p className="text-sm text-soft">
          Quem administra a equipa pede e abre os dados dos atletas. Para o fazeres tu, a secção
          precisa de uma chave própria.
        </p>
        <Link to={`/equipas/${team.id}/gerir/seccoes/${section}`} className={buttonClass("quiet")}>
          <ICONS.password aria-hidden="true" className="size-4" />
          Ver a chave da secção
        </Link>
      </Section>
    );
  }
  return (
    <>
      <AskData rows={asked} />
      <SharedData rows={shared} owner={{ teamId: team.id, sectionId: entry.key_section_id }} />
    </>
  );
}

const sum = (rows: readonly Enrollment[], read: (row: Enrollment) => number | null) =>
  rows.reduce((total, row) => total + (read(row) ?? 0), 0);

function Totals({ rows }: { rows: readonly Enrollment[] }) {
  const active = rows.filter((row) => row.status !== "cancelled");
  return (
    <Section icon={ICONS.budget} title="Custos desta prova">
      <Facts
        rows={[
          ["Inscrições", String(active.length)],
          [
            "Total",
            formatCents(sum(active, (row) => row.actual_price_cents ?? row.quoted_price_cents)),
          ],
          ["Parte da equipa", formatCents(sum(active, (row) => row.team_share_cents))],
          ["Parte dos atletas", formatCents(sum(active, (row) => row.athlete_share_cents))],
        ]}
      />
    </Section>
  );
}

function Steps({ chosen }: { chosen: readonly Enrollment[] }) {
  const { api } = useServices();
  const team = useTeam();
  const fitting = (step: Step) =>
    chosen
      .filter((row) => (step.from as readonly string[]).includes(row.status))
      .map((row) => row.id);
  const move = useAction((step: Step) =>
    ask(
      api.POST("/api/v1/teams/{team_id}/enrollments/progress", {
        params: { path: { team_id: team.id } },
        body: { enrollment_ids: fitting(step), status: step.status },
      }),
    ),
  );
  if (chosen.length === 0) {
    return (
      <p className="text-sm text-soft">
        Escolhe atletas para aprovar, marcar como inscritos ou pedir dados.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-ink">
        {count(chosen.length, "inscrição escolhida", "inscrições escolhidas")}
      </p>
      <Failure text={move.error} />
      <div className="flex flex-wrap gap-2">
        {STEPS.filter((step) => fitting(step).length > 0).map((step) => (
          <Action
            key={step.status}
            look={step.status === "cancelled" ? "danger" : "quiet"}
            busy={move.busy}
            confirm={step.confirm}
            onClick={() => move.act(step)}
          >
            {step.label} ({fitting(step).length})
          </Action>
        ))}
      </div>
    </div>
  );
}
