import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { climbText } from "../../climb.ts";
import { formatMoment, formatMonth, today } from "../../format.ts";
import { groupBy } from "../../group.ts";
import { enrollmentStatus, stageName, statusTone } from "../../labels.ts";
import { useServices } from "../context.tsx";
import { FactorAlert } from "../account/FactorNeeded.tsx";
import { ExpiryAlert, QuestionAlert } from "../Home.tsx";
import { Choices } from "../parts/Choices.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Page } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { SectionFilter } from "../parts/SectionFilter.tsx";
import { useParam } from "../parts/useParam.ts";
import { useYear, YearSwitch } from "../parts/Year.tsx";
import { RaceCard } from "../race/RaceCard.tsx";
import { ReviewCards } from "../race/ReviewCard.tsx";
import { SectionBadge } from "../race/SectionBadge.tsx";
import { VoteButtons } from "../race/Vote.tsx";
import { useManages, useTeam } from "../session.tsx";

type Card = Schemas["SeasonCard"];

// The value of the first one is empty, because the address then says nothing.
const VIEWS = [
  { value: "", label: "Próximas", icon: ICONS.next },
  { value: "votar", label: "Em votação", icon: ICONS.yes },
  { value: "mine", label: "As minhas", icon: ICONS.mine },
  { value: "past", label: "Passadas", icon: ICONS.past },
] as const;
type View = (typeof VIEWS)[number]["value"];

const TESTS: Record<View, (card: Card, now: string) => boolean> = {
  "": ({ race, terms }, now) => race.start_date >= now && terms.stage === "selected",
  votar: ({ race, terms }, now) => race.start_date >= now && terms.stage === "candidate",
  mine: ({ mine }) => mine !== null && mine.status !== "cancelled",
  past: ({ race, terms }, now) => race.start_date < now && terms.stage === "selected",
};

/** The coming races, also those of next year, or the races of one past year. */
export function SeasonPage() {
  const { read } = useServices();
  const [param, setParam] = useParam("vista");
  const [chosen, setChosen] = useParam("seccao");
  const team = useTeam();
  const sections = useQuery(read.sections(team.id)).data ?? [];
  // An address can name a section that is gone. It then shows every race, as the list says.
  const section = sections.some((row) => row.id === chosen) ? chosen : "";
  const view = VIEWS.find(({ value }) => value === param)?.value ?? "";
  return (
    <Page title="Época" actions={view === "past" ? <YearSwitch /> : null}>
      <FactorAlert team={team.id} />
      <ExpiryAlert />
      <QuestionAlert />
      <ReviewCards />
      <Choices label="Provas a mostrar" options={VIEWS} value={view} onChange={setParam} />
      {sections.length > 0 ? (
        <SectionFilter
          all="Todas as provas"
          sections={sections}
          value={section}
          onChange={setChosen}
        />
      ) : null}
      {view === "past" ? <PastYear section={section} /> : <Coming view={view} section={section} />}
    </Page>
  );
}

function pick(cards: readonly Card[], view: View, section: string): Card[] {
  const now = today();
  return cards
    .filter(({ terms }) => terms.stage !== "dropped" && (!section || terms.section_id === section))
    .filter((card) => TESTS[view](card, now));
}

function PastYear({ section }: { section: string }) {
  const { read } = useServices();
  const query = useQuery(read.season(useTeam().id, useYear()));
  return (
    <Loaded query={query}>
      {(cards) => <Months view="past" cards={pick(cards, "past", section)} />}
    </Loaded>
  );
}

function Coming({ view, section }: { view: View; section: string }) {
  const { read } = useServices();
  const team = useTeam();
  const year = Number(today().slice(0, 4));
  const current = useQuery(read.season(team.id, year));
  const following = useQuery(read.season(team.id, year + 1));
  return (
    <Loaded query={current}>
      {(cards) => (
        <Loaded query={following}>
          {(later) => <Months view={view} cards={pick([...cards, ...later], view, section)} />}
        </Loaded>
      )}
    </Loaded>
  );
}

const EMPTY: Record<View, string> = {
  "": "Quando a equipa escolher provas, aparecem aqui.",
  votar: "Quando a equipa puser provas à votação, dizes aqui a quais gostavas de ir.",
  mine: "Abre uma prova e escolhe “Quero ir” para te inscreveres.",
  past: "A equipa não tem provas feitas neste ano.",
};

function NoRaces({ view }: { view: View }) {
  const { id } = useTeam();
  const chooses = useManages() && (view === "" || view === "votar");
  return (
    <Empty title="Sem provas nesta lista" icon={ICONS.season}>
      <p>
        {chooses
          ? "Escolhe provas no calendário nacional, ou acrescenta uma que lá não esteja."
          : EMPTY[view]}
      </p>
      {chooses ? (
        <Link to={`/equipas/${id}/gerir/provas`} className={buttonClass()}>
          <ICONS.races aria-hidden="true" className="size-4" />
          Escolher provas
        </Link>
      ) : null}
    </Empty>
  );
}

function Months({ view, cards }: { view: View; cards: readonly Card[] }) {
  if (cards.length === 0) {
    return <NoRaces view={view} />;
  }
  return groupBy(cards, (card) => card.race.start_date.slice(0, 7)).map(([month, rows]) => (
    <section key={month} aria-labelledby={`month-${month}`} className="space-y-3">
      <h2 id={`month-${month}`} className="text-sm font-semibold text-soft first-letter:uppercase">
        {formatMonth(month)}
      </h2>
      <ul className="space-y-3">
        {rows.map((card) => (
          <SeasonRow key={card.entry_id} card={card} />
        ))}
      </ul>
    </section>
  ));
}

/** The own place in a race, if the member has one. */
function OwnPlace({ race, mine }: Pick<Card, "race" | "mine">) {
  const run = race.distances.find((item) => item.id === mine?.distance_id);
  return mine && mine.status !== "cancelled" ? (
    <Badge tone={statusTone(mine.status)}>
      {enrollmentStatus(mine.status)}
      {mine.distance_name ? ` · ${mine.distance_name}` : ""}
      {run?.elevation_gain_m ? ` · ${climbText(run.elevation_gain_m, race.event_type)}` : ""}
    </Badge>
  ) : null;
}

function SeasonRow({ card: { race, terms, mine, going } }: { card: Card }) {
  const candidate = terms.stage === "candidate";
  const badges = (
    <>
      <SectionBadge id={terms.section_id} />
      {candidate ? <Badge tone="special">{stageName("candidate")}</Badge> : null}
      <OwnPlace race={race} mine={mine} />
    </>
  );
  return (
    <RaceCard race={race} section={terms.section_id} going={going} badges={badges}>
      {race.start_date >= today() ? (
        <>
          {terms.deadline ? (
            <p className="flex items-center gap-1.5 text-sm text-soft">
              <ICONS.next aria-hidden="true" className="size-4" />
              Prazo da equipa: {formatMoment(terms.deadline)}
            </p>
          ) : null}
          {candidate ? <VoteButtons raceId={race.id} section={terms.section_id} /> : null}
        </>
      ) : null}
    </RaceCard>
  );
}
