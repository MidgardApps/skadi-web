import { useQuery } from "@tanstack/react-query";
import { ListFilter } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { discover, monthsOf, readFilters, writeFilters, type Filters } from "../../discover.ts";
import { formatMonth, formatNumber } from "../../format.ts";
import { count, DISTRICTS, options, RACE_TYPES, raceType, stageName } from "../../labels.ts";
import { rank, weightsOf, type RankedRace, type Scoring } from "../../ranking.ts";
import { useServices } from "../context.tsx";
import { InScope, type Scope } from "../manage/Scope.tsx";
import { Chips } from "../parts/Chips.tsx";
import { Input, Select } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Fold, Page } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { RaceCard } from "../race/RaceCard.tsx";
import { VoteCount } from "../race/Vote.tsx";
import { useTeam } from "../session.tsx";
import { Breakdown } from "./Breakdown.tsx";
import { WeightSliders } from "./WeightSliders.tsx";

const PAGE = 20;
const SORT = "score";
const SORTS: [string, string][] = [
  ["score", "Pontuação"],
  ["date", "Data"],
  ["near", "Mais perto"],
];

/** Every coming race, ranked for the team or for one of its sections. Only for admins. */
export function DiscoverPage() {
  const here = `/equipas/${useTeam().id}`;
  return (
    <Page
      title="Provas"
      width="wide"
      intro="As provas que vêm aí, pela tua pontuação. Abre uma para a escolheres ou a pores à votação."
      actions={
        <>
          <Link to="proxima-epoca" className={buttonClass("quiet")}>
            <ICONS.again aria-hidden="true" className="size-4" />
            Para a próxima época
          </Link>
          <Link to={`${here}/provas/nova`} className={buttonClass("quiet")}>
            <ICONS.add aria-hidden="true" className="size-4" />
            Acrescentar prova
          </Link>
        </>
      }
    >
      <InScope>{(scope) => <Races key={scope.id ?? ""} scope={scope} />}</InScope>
    </Page>
  );
}

function Races({ scope }: { scope: Scope }) {
  const { read } = useServices();
  const { id } = useTeam();
  const races = useQuery(read.races(id));
  const ranking = useQuery(read.ranking(id, scope.id));
  return (
    <Loaded query={races}>
      {(cards) => (
        <Loaded query={ranking}>
          {(found) => (
            <Catalog
              key={JSON.stringify(weightsOf(found.scoring))}
              section={scope.id}
              cards={cards}
              ranking={found}
            />
          )}
        </Loaded>
      )}
    </Loaded>
  );
}

function Catalog({
  section,
  cards,
  ranking,
}: {
  section: string | undefined;
  cards: Schemas["RaceCard"][];
  ranking: Schemas["Ranking"];
}) {
  const { scoring, items } = ranking;
  const [search, setSearch] = useSearchParams();
  const filters = useMemo(() => readFilters(search, SORT), [search]);
  const [weights, setWeights] = useState(() => weightsOf(scoring));
  // The sliders stay quick while the list follows.
  const settled = useDeferredValue(weights);
  const ranked = useMemo(() => rank(scoring, settled, items), [scoring, settled, items]);
  const found = useMemo(() => discover(cards, ranked, filters), [cards, ranked, filters]);
  const change = (next: Partial<Filters>) =>
    setSearch((before) => writeFilters(before, { ...filters, ...next }, SORT), { replace: true });
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[20rem_1fr]">
      <div className="space-y-4">
        <FilterPanel filters={filters} months={monthsOf(cards)} onChange={change} />
        <WeightSliders
          section={section}
          scoring={scoring}
          weights={weights}
          onChange={setWeights}
        />
      </div>
      <div className="min-w-0 space-y-3">
        <ActiveFilters filters={filters} onChange={change} />
        <Results
          key={JSON.stringify(filters)}
          section={section}
          races={found}
          ranked={ranked}
          scoring={scoring}
          weights={settled}
        />
      </div>
    </div>
  );
}

const NOTHING: Partial<Filters> = { text: "", type: "", month: "", district: "", near: 0 };

/** Each filter that hides races, with a way to take only that one off. */
function ActiveFilters({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (next: Partial<Filters>) => void;
}) {
  const labels: Record<string, string> = {
    text: filters.text && `“${filters.text}”`,
    type: filters.type && raceType(filters.type),
    month: filters.month && formatMonth(filters.month),
    district: filters.district,
    near: filters.near > 0 ? `até ${filters.near} km` : "",
  };
  const chips = Object.entries(labels)
    .filter(([, label]) => label)
    .map(([key, label]) => ({
      key,
      label,
      onRemove: () => onChange({ [key]: NOTHING[key as keyof Filters] }),
    }));
  return <Chips chips={chips} onClear={() => onChange(NOTHING)} />;
}

function FilterPanel({
  filters,
  months,
  onChange,
}: {
  filters: Filters;
  months: string[];
  onChange: (next: Partial<Filters>) => void;
}) {
  return (
    <Fold
      title={
        <>
          <ListFilter aria-hidden="true" className="size-4" />
          Filtros
        </>
      }
    >
      <div className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-1">
        <Input
          label="Procurar"
          icon={ICONS.search}
          type="search"
          value={filters.text}
          onChange={(event) => onChange({ text: event.target.value })}
        />
        <Select
          label="Ordenar por"
          icon={ICONS.sort}
          value={filters.sort}
          onChange={(event) => onChange({ sort: event.target.value as Filters["sort"] })}
          options={SORTS}
        />
        <Select
          label="Tipo"
          icon={ICONS.type}
          value={filters.type}
          onChange={(event) => onChange({ type: event.target.value })}
          options={[["", "Todos"], ...options(RACE_TYPES)]}
        />
        <Select
          label="Mês"
          icon={ICONS.month}
          value={filters.month}
          onChange={(event) => onChange({ month: event.target.value })}
          options={[
            ["", "Todos"],
            ...months.map((month): [string, string] => [month, formatMonth(month)]),
          ]}
        />
        <Select
          label="Distrito"
          icon={ICONS.district}
          value={filters.district}
          onChange={(event) => onChange({ district: event.target.value })}
          options={[["", "Todos"], ...DISTRICTS.map((name): [string, string] => [name, name])]}
        />
        <Select
          label="Distância à base"
          icon={ICONS.near}
          value={String(filters.near)}
          onChange={(event) => onChange({ near: Number(event.target.value) })}
          options={[
            ["0", "Qualquer"],
            ["30", "Até 30 km"],
            ["60", "Até 60 km"],
            ["120", "Até 120 km"],
            ["250", "Até 250 km"],
          ]}
        />
      </div>
    </Fold>
  );
}

interface ResultsProps {
  section: string | undefined;
  races: Schemas["RaceCard"][];
  ranked: ReadonlyMap<string, RankedRace>;
  scoring: Scoring;
  weights: readonly number[];
}

function Results({ races, ranked, ...settings }: ResultsProps) {
  const [shown, setShown] = useState(PAGE);
  if (races.length === 0) {
    return (
      <Empty title="Nenhuma prova com estes filtros" icon={ICONS.search}>
        Alarga a procura, por exemplo a outro mês ou distrito.
      </Empty>
    );
  }
  return (
    <div className="min-w-0 space-y-3">
      <h2 className="text-sm font-normal text-soft">
        <span role="status">{count(races.length, "prova", "provas")}</span>
      </h2>
      <ul className="space-y-3">
        {races.slice(0, shown).map((race) => (
          <Candidate key={race.id} race={race} ranked={ranked.get(race.id)} {...settings} />
        ))}
      </ul>
      {shown < races.length ? (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE)}
          className={`${buttonClass("quiet")} w-full`}
        >
          Mostrar mais
        </button>
      ) : null}
    </div>
  );
}

function Candidate({
  section,
  race,
  ranked,
  scoring,
  weights,
}: Omit<ResultsProps, "races" | "ranked"> & {
  race: Schemas["RaceCard"];
  ranked: RankedRace | undefined;
}) {
  const km = ranked?.home_km;
  const badges = (
    <>
      {race.custom ? <Badge>Da equipa</Badge> : null}
      {ranked?.stage ? <Badge tone="special">{stageName(ranked.stage)}</Badge> : null}
      {km == null ? null : <Badge>a {formatNumber(Math.round(km))} km</Badge>}
    </>
  );
  return (
    <RaceCard race={race} section={section} badges={badges}>
      {ranked ? <Breakdown scoring={scoring} weights={weights} ranked={ranked} /> : null}
      <VoteCount raceId={race.id} />
    </RaceCard>
  );
}
