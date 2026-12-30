import { useQuery } from "@tanstack/react-query";

import type { Schemas } from "../../api/client.ts";
import type { BoardQuery } from "../../api/queries.ts";
import { barOf, boardLook } from "../../league/boards.ts";
import { formatMonth, today } from "../../format.ts";
import { useServices } from "../context.tsx";
import { Choices } from "../parts/Choices.tsx";
import { Select } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { SectionFilter } from "../parts/SectionFilter.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { useParam } from "../parts/useParam.ts";
import { useMe, useTeam } from "../session.tsx";

type Board = Schemas["Board"];

const KINDS = [
  { kind: "training", param: "", label: "Treinos", icon: ICONS.runs },
  { kind: "race", param: "provas", label: "Provas", icon: ICONS.medal },
] as const;

const YEARS = 10;

/** Offer this year and the ones before, and all time. */
function yearOptions(): (readonly [string, string])[] {
  const now = Number(today().slice(0, 4));
  const years = Array.from({ length: YEARS }, (_, back) => String(now - back));
  return [["", "Desde sempre"], ...years.map((year) => [year, year] as const)];
}

function monthOptions(year: string): (readonly [string, string])[] {
  const months = Array.from({ length: 12 }, (_, at) => String(at + 1));
  const name = (month: string) => formatMonth(`${year}-${month.padStart(2, "0")}-01`);
  return [["", "Ano inteiro"], ...months.map((month) => [month, name(month)] as const)];
}

/** Turn the filters of the page into the question for the server. */
function asQuery(kind: BoardQuery["kind"], year: string, month: string, section: string) {
  const query: BoardQuery = { kind };
  if (year) {
    query.year = Number(year);
  }
  if (year && month) {
    query.month = Number(month);
  }
  if (section) {
    query.section_id = section;
  }
  return query;
}

/** Who ran most, highest, and fastest. */
export function Boards() {
  const { read } = useServices();
  const { id } = useTeam();
  const [kindParam, setKind] = useParam("tipo");
  const [year, setYear] = useParam("ano");
  const [month, setMonth] = useParam("mes");
  const [section, setSection] = useParam("seccao");
  const sections = useQuery(read.sections(id)).data ?? [];
  const chosen = KINDS.find((item) => item.param === kindParam) ?? KINDS[0];
  const boards = useQuery(read.boards(id, asQuery(chosen.kind, year, month, section)));
  return (
    <Section title="Classificações" icon={ICONS.league}>
      <Choices
        label="O que comparar"
        options={KINDS.map(({ param, label, icon }) => ({ value: param, label, icon }))}
        value={chosen.param}
        onChange={setKind}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          label="Período"
          icon={ICONS.month}
          value={year}
          onChange={(event) => setYear(event.target.value)}
          options={yearOptions()}
        />
        {year ? (
          <Select
            label="Mês"
            icon={ICONS.month}
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            options={monthOptions(year)}
          />
        ) : null}
        {sections.length > 0 ? (
          <SectionFilter
            all="Toda a equipa"
            sections={sections}
            value={section}
            onChange={setSection}
          />
        ) : null}
      </div>
      <Loaded query={boards}>{(rows) => <BoardView rows={rows} />}</Loaded>
    </Section>
  );
}

const ICON_OF = {
  time: ICONS.time,
  distance: ICONS.distance,
  climb: ICONS.climb,
  streak: ICONS.streak,
  runs: ICONS.runs,
} as const;

/** The own best places, and one board at a time. */
function BoardView({ rows }: { rows: readonly Board[] }) {
  const [chosen, choose] = useParam("quadro");
  const board = rows.find((row) => row.key === chosen) ?? rows[0];
  if (!board) {
    return (
      <Empty title="Ainda não há corridas aqui" icon={ICONS.league}>
        <p>Entra na liga e junta o ficheiro de uma corrida.</p>
      </Empty>
    );
  }
  return (
    <>
      <OwnPlaces rows={rows} open={board.key} onChoose={choose} />
      <div className="max-w-md">
        <Select
          label="Classificação"
          icon={ICONS.league}
          value={board.key}
          onChange={(event) => choose(event.target.value)}
          options={rows.map((row) => [row.key, boardLook(row.key).title] as const)}
        />
      </div>
      <BoardList board={board} />
    </>
  );
}

const MOST = 4;

function OwnPlaces({
  rows,
  open,
  onChoose,
}: {
  rows: readonly Board[];
  open: string;
  onChoose: (key: string) => void;
}) {
  const me = useMe().id;
  const own = rows
    .flatMap(({ key, places }) => {
      const place = places.find((item) => item.user_id === me);
      return place ? [{ key, place }] : [];
    })
    .sort((a, b) => a.place.rank - b.place.rank)
    .slice(0, MOST);
  return own.length > 0 ? (
    <ul aria-label="Os teus melhores lugares" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {own.map(({ key, place }) => {
        const { title, kind, show } = boardLook(key);
        const Icon = ICON_OF[kind];
        return (
          <li key={key}>
            <button
              type="button"
              aria-pressed={key === open}
              onClick={() => onChoose(key)}
              className="h-full w-full space-y-1 rounded-lg border border-line p-3 text-left hover:bg-strong aria-pressed:border-accent aria-pressed:bg-accent-soft"
            >
              <span className="flex items-start gap-1.5 text-xs text-soft">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {title}
              </span>
              <span className="flex flex-wrap items-baseline gap-x-2 text-ink">
                <span className="text-xl font-bold tabular-nums">{place.rank}.º</span>
                <span className="text-sm tabular-nums">{show(place.value)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  ) : null;
}

const MEDALS = ["text-amber-ink", "text-soft", "text-violet-ink"];

function Rank({ rank }: { rank: number }) {
  const medal = MEDALS[rank - 1];
  return (
    <span className="flex w-12 shrink-0 items-center gap-1 text-soft tabular-nums">
      {rank}.º
      {medal ? <ICONS.medal aria-hidden="true" className={`size-4 ${medal}`} /> : null}
    </span>
  );
}

function BoardList({ board }: { board: Board }) {
  const me = useMe().id;
  const { title, help, kind, show } = boardLook(board.key);
  const first = board.places[0]?.value ?? 0;
  const Icon = ICON_OF[kind];
  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Icon aria-hidden="true" className="size-4 text-accent" />
        {title}
      </h3>
      {help ? <p className="text-xs text-soft">{help}</p> : null}
      <ol className="mt-2 space-y-1 text-sm">
        {board.places.map((place) => {
          const own = place.user_id === me;
          return (
            <li
              key={place.user_id}
              className={`flex items-center gap-3 rounded-lg px-2 py-2 text-ink ${own ? "bg-accent-soft font-semibold" : ""}`}
            >
              <Rank rank={place.rank} />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {place.alias}
                    {own ? " (tu)" : ""}
                  </span>
                  <span className="shrink-0 tabular-nums">{show(place.value)}</span>
                </span>
                <span
                  aria-hidden="true"
                  className="block h-1.5 overflow-hidden rounded-full bg-strong"
                >
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{ width: `${barOf(kind, place.value, first) * 100}%` }}
                  />
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
