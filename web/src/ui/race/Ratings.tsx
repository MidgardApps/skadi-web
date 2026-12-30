import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";

import type { Schemas } from "../../api/client.ts";
import { formatNumber } from "../../format.ts";
import { useServices } from "../context.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Loaded } from "../parts/States.tsx";
import { useMe, useTeam } from "../session.tsx";
import { AGAIN, PARTS, ReviewForm } from "./ReviewForm.tsx";

type Rating = Schemas["RatingView"];

/** A mark from 1 to 5, as stars. */
export function Stars({ mark }: { mark: number }) {
  return (
    <span
      role="img"
      aria-label={`${formatNumber(mark)} em 5`}
      className="inline-flex text-amber-ink"
    >
      {[1, 2, 3, 4, 5].map((step) => (
        <Star
          key={step}
          aria-hidden="true"
          className={`size-4 ${step <= Math.round(mark) ? "fill-current" : "opacity-40"}`}
        />
      ))}
    </span>
  );
}

/** What the team thinks of every edition. Who took part in this one can say it here. */
export function Ratings({ race, ran }: { race: Schemas["RaceView"]; ran: boolean }) {
  const { read } = useServices();
  const me = useMe();
  const query = useQuery(read.ratings(useTeam().id, race.id));
  const year = Number(race.facts.start_date.slice(0, 4));
  return (
    <Loaded query={query}>
      {({ average, items }) => {
        const mine = items.find((item) => item.user_id === me.id && item.year === year);
        return ran || items.length > 0 ? (
          <Section
            title="Opiniões da equipa"
            icon={ICONS.again}
            actions={
              average === null ? null : (
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  {formatNumber(average)}
                  <Stars mark={average} />
                </span>
              )
            }
          >
            {items.length > 0 ? (
              <ul className="divide-y divide-line">
                {items.map((item) => (
                  <Opinion key={`${item.user_id}${item.year}`} item={item} />
                ))}
              </ul>
            ) : null}
            {ran || mine ? <Own raceId={race.id} mine={mine} /> : null}
          </Section>
        ) : null;
      }}
    </Loaded>
  );
}

function Opinion({ item }: { item: Rating }) {
  const details = PARTS.flatMap(([key, label]) => (item[key] ? [`${label}: ${item[key]}`] : []));
  const again = AGAIN.find(({ value }) => value === item.again)?.label;
  return (
    <li className="space-y-1 py-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
        {item.alias}, {item.year}
        <Stars mark={item.overall} />
        {again ? (
          <span className="font-normal text-soft">Voltava: {again.toLowerCase()}</span>
        ) : null}
      </p>
      {details.length > 0 ? <p className="text-xs text-soft">{details.join(" · ")}</p> : null}
      {item.tips ? <p className="break-words whitespace-pre-line text-ink">{item.tips}</p> : null}
    </li>
  );
}

function Own({ raceId, mine }: { raceId: string; mine: Rating | undefined }) {
  return (
    <details open={mine?.again == null} className="rounded-lg border border-line p-3">
      <summary className="text-sm font-medium text-ink">
        {mine ? "Mudar a minha opinião" : "Dar a minha opinião"}
      </summary>
      <div className="pt-4">
        <ReviewForm key={mine ? "known" : "new"} raceId={raceId} mine={mine} />
      </div>
    </details>
  );
}
