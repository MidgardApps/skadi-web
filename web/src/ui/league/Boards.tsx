import { useQuery } from "@tanstack/react-query";

import type { Schemas } from "../../api/client.ts";
import type { BoardQuery } from "../../api/queries.ts";
import { boardLook } from "../../league/boards.ts";
import { formatMonth, today } from "../../format.ts";
import { useServices } from "../context.tsx";
import { Select } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { SectionFilter } from "../parts/SectionFilter.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { choiceClass } from "../parts/styles.ts";
import { useParam } from "../parts/useParam.ts";
import { useMe, useTeam } from "../session.tsx";

const KINDS = [
  { kind: "training", param: "", label: "Treinos" },
  { kind: "race", param: "provas", label: "Provas" },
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
    <Section title="Classificações">
      <div role="group" aria-label="O que comparar" className="flex flex-wrap gap-2">
        {KINDS.map((item) => (
          <button
            key={item.kind}
            type="button"
            aria-pressed={item === chosen}
            onClick={() => setKind(item.param)}
            className={choiceClass(item === chosen)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          label="Período"
          value={year}
          onChange={(event) => setYear(event.target.value)}
          options={yearOptions()}
        />
        {year ? (
          <Select
            label="Mês"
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
      <Loaded query={boards}>{(rows) => <BoardGrid rows={rows} />}</Loaded>
    </Section>
  );
}

function BoardGrid({ rows }: { rows: readonly Schemas["Board"][] }) {
  return rows.length > 0 ? (
    <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((board) => (
        <BoardList key={board.key} board={board} />
      ))}
    </div>
  ) : (
    <Empty title="Ainda não há corridas aqui">
      <p>Entra na liga e junta o ficheiro de uma corrida.</p>
    </Empty>
  );
}

function BoardList({ board }: { board: Schemas["Board"] }) {
  const me = useMe().id;
  const { title, help, show } = boardLook(board.key);
  return (
    <div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {help ? <p className="text-xs text-soft">{help}</p> : null}
      <ol className="divide-y divide-line text-sm">
        {board.places.map((place) => (
          <li
            key={place.user_id}
            className={`flex items-baseline gap-3 py-2 text-ink ${place.user_id === me ? "font-semibold" : ""}`}
          >
            <span className="w-8 shrink-0 text-soft tabular-nums">{place.rank}.º</span>
            <span className="min-w-0 grow truncate">{place.alias}</span>
            <span className="tabular-nums">{show(place.value)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
