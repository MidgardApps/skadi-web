import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { formatDay, formatTime } from "../../format.ts";
import { count, OUTCOMES } from "../../labels.ts";
import { useServices } from "../context.tsx";
import { Select } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page, Section, Wide } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { useParam } from "../parts/useParam.ts";
import { useTeam } from "../session.tsx";

type Circuit = Schemas["CircuitView"];
type Season = Schemas["CircuitSeason"];
type Athlete = Schemas["CircuitAthlete"];

/** How the team did in the circuits, race by race. */
export function CircuitsPage() {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.circuits(team.id));
  return (
    <Page
      title="Circuitos"
      width="wide"
      intro="As provas de cada circuito que a equipa escolheu ou correu. Cada circuito tem as suas regras de pontos, por isso aqui não há pontos."
      back={{ to: `/equipas/${team.id}/estatisticas`, label: "Estatísticas" }}
    >
      <Loaded query={query}>
        {(circuits) =>
          circuits.length > 0 ? (
            <Chosen circuits={circuits} />
          ) : (
            <Empty icon={ICONS.distance} title="Ainda não há circuitos">
              Um circuito aparece aqui quando a equipa escolhe uma das suas provas. Um administrador
              pode juntar uma prova a um circuito, na página da prova.
            </Empty>
          )
        }
      </Loaded>
    </Page>
  );
}

function Chosen({ circuits }: { circuits: Circuit[] }) {
  const { read } = useServices();
  const team = useTeam();
  const [name, setName] = useParam("nome");
  const [year, setYear] = useParam("ano");
  const circuit = circuits.find((item) => item.name === name) ?? circuits[0]!;
  const shown = circuit.years.find((item) => String(item) === year) ?? circuit.years[0]!;
  const query = useQuery(read.circuit(team.id, circuit.name, shown));
  return (
    <>
      <div className="grid max-w-xl gap-4 sm:grid-cols-2">
        <Select
          label="Circuito"
          value={circuit.name}
          onChange={(event) => setName(event.target.value)}
          options={circuits.map((item) => [item.name, item.name] as const)}
        />
        <Select
          label="Ano"
          value={String(shown)}
          onChange={(event) => setYear(event.target.value)}
          options={circuit.years.map((item) => [String(item), String(item)] as const)}
        />
      </div>
      <Loaded query={query}>
        {(season) => (
          <Section icon={ICONS.distance} title={`${circuit.name}, ${shown}`}>
            <Table season={season} />
          </Section>
        )}
      </Loaded>
    </>
  );
}

function cell(result: Athlete["results"][number] | undefined): string {
  if (!result) {
    return "—";
  }
  const place = result.overall_rank ? ` (${result.overall_rank}.º)` : "";
  return result.seconds
    ? `${formatTime(result.seconds)}${place}`
    : (OUTCOMES[result.outcome] ?? result.outcome);
}

const finished = ({ results }: Athlete) =>
  results.filter((result) => result.outcome === "finished").length;

function Table({ season: { races, athletes } }: { season: Season }) {
  const team = useTeam();
  return (
    <>
      <Wide label="Resultados no circuito">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-soft">
            <tr>
              <th scope="col" className="py-1.5 pr-4 font-medium">
                Prova
              </th>
              {athletes.map((athlete) => (
                <th key={athlete.user_id} scope="col" className="py-1.5 pr-4 font-medium">
                  <span className="text-ink">{athlete.alias}</span>
                  <span className="block font-normal whitespace-nowrap">
                    {count(finished(athlete), "prova", "provas")}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {races.map((race) => (
              <tr key={race.race_id}>
                <th scope="row" className="py-2 pr-4 font-normal">
                  <Link
                    to={`/equipas/${team.id}/provas/${race.race_id}`}
                    className="font-medium text-link underline"
                  >
                    {race.name}
                  </Link>
                  <span className="block text-xs text-soft">{formatDay(race.day)}</span>
                </th>
                {athletes.map((athlete) => (
                  <td
                    key={athlete.user_id}
                    className="py-2 pr-4 whitespace-nowrap text-ink tabular-nums"
                  >
                    {cell(athlete.results.find((result) => result.race_id === race.race_id))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
      {athletes.length > 0 ? null : (
        <p className="text-sm text-soft">Ainda não há resultados confirmados nestas provas.</p>
      )}
    </>
  );
}
