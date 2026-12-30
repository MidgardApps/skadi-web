import type { Schemas } from "../../api/client.ts";
import { groupBy } from "../../group.ts";
import { enrollmentStatus, statusTone } from "../../labels.ts";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { distanceName } from "./Distances.tsx";

/** Who goes, by distance. */
export function Roster({
  race,
  entry,
}: {
  race: Schemas["RaceView"];
  entry: Schemas["SeasonRace"];
}) {
  const runners = entry.runners.filter((runner) => runner.status !== "cancelled");
  const groups = groupBy(
    runners,
    (runner) => distanceName(race.facts, runner) || "Distância por escolher",
  );
  return (
    <Section
      icon={ICONS.team}
      title={`Quem vai? ${runners.length > 0 ? `(${runners.length})` : ""}`.trim()}
    >
      {runners.length === 0 ? (
        <p className="text-sm text-soft">Ainda ninguém. Sê a primeira pessoa a inscrever-se.</p>
      ) : null}
      {groups.map(([name, people]) => (
        <div key={name} className="space-y-1.5">
          <h3 className="text-sm font-medium text-soft">{name}</h3>
          <ul className="flex flex-wrap gap-2">
            {people.map((runner) => (
              <li
                key={runner.user_id}
                className="flex items-center gap-2 rounded-lg bg-muted px-3 py-1.5 text-sm text-ink"
              >
                {runner.alias}
                <Badge tone={statusTone(runner.status)}>{enrollmentStatus(runner.status)}</Badge>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Section>
  );
}
