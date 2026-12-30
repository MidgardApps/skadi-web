/** Races that are over and wait for the opinion of who took part. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { Schemas } from "../../api/client.ts";
import { formatRaceDay, today } from "../../format.ts";
import { useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { useMe, useTeam } from "../session.tsx";
import { ReviewForm } from "./ReviewForm.tsx";

/** The questions of this year and of the last one, because a race in December asks in January. */
export function ReviewCards() {
  const { read } = useServices();
  const { id } = useTeam();
  const year = Number(today().slice(0, 4));
  const now = useQuery(read.season(id, year)).data ?? [];
  const before = useQuery(read.season(id, year - 1)).data ?? [];
  const due = [...before, ...now].filter((card) => card.review_due);
  return due.map((card) => <ReviewCard key={card.entry_id} race={card.race} />);
}

function ReviewCard({ race }: { race: Schemas["RaceCard"] }) {
  const { read } = useServices();
  const me = useMe().id;
  const [open, setOpen] = useState(false);
  const ratings = useQuery({ ...read.ratings(useTeam().id, race.id), enabled: open });
  const year = Number(race.start_date.slice(0, 4));
  return (
    <Section
      title={`Como foi ${race.name}?`}
      icon={ICONS.again}
      intro={`${formatRaceDay(race.start_date)}. A tua opinião ajuda a escolher as provas da próxima época.`}
    >
      {open && !ratings.isPending ? (
        <ReviewForm
          raceId={race.id}
          mine={ratings.data?.items.find((item) => item.user_id === me && item.year === year)}
        />
      ) : (
        <Action look="main" icon={ICONS.yes} onClick={() => setOpen(true)}>
          Dizer se voltavas
        </Action>
      )}
    </Section>
  );
}
