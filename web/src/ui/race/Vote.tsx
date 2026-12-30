import { useQuery } from "@tanstack/react-query";

import { ask } from "../../api/client.ts";
import { count } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Failure } from "../parts/States.tsx";
import { choiceClass } from "../parts/styles.ts";
import { useMine, useTeam } from "../session.tsx";

const ANSWERS = [
  [2, "Quero ir", ICONS.yes],
  [1, "Talvez", ICONS.maybe],
  [0, "Não me interessa", ICONS.no],
] as const;

function useVotes(raceId: string) {
  const { read } = useServices();
  return useQuery(read.votes(useTeam().id)).data?.find((row) => row.race_id === raceId);
}

/** How many people of the team want to go. */
export function VoteCount({ raceId }: { raceId: string }) {
  const votes = useVotes(raceId);
  return votes && votes.yes + votes.maybe > 0 ? (
    <p className="flex items-center gap-1.5 text-sm text-soft">
      <ICONS.yes aria-hidden="true" className="size-4" />
      {count(votes.yes, "pessoa quer", "pessoas querem")} ir
      {votes.maybe ? `, ${votes.maybe} talvez` : ""}
    </p>
  ) : null;
}

/** Say how interesting a candidate is. Pressing the same answer again takes it back. */
export function VoteButtons({ raceId, section }: { raceId: string; section: string | null }) {
  const { api } = useServices();
  const team = useTeam();
  const votes = useVotes(raceId);
  const belongs = useMine(section);
  const vote = useAction((answer: number) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/races/{race_id}/vote", {
        params: { path: { team_id: team.id, race_id: raceId } },
        body: { value: votes?.mine === answer ? null : answer },
      }),
    ),
  );
  return (
    <div className="space-y-2">
      {belongs ? (
        <div role="group" aria-label="O teu interesse" className="flex flex-wrap gap-2">
          {ANSWERS.map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              disabled={vote.busy}
              aria-pressed={votes?.mine === value}
              onClick={() => vote.act(value)}
              className={choiceClass(votes?.mine === value)}
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-soft">Votam os atletas desta secção.</p>
      )}
      <VoteCount raceId={raceId} />
      <Failure text={vote.error} />
    </div>
  );
}

/** The vote for a race that the team still considers. */
export function Vote({ raceId, section }: { raceId: string; section: string | null }) {
  return (
    <Section
      title="Gostavas de ir?"
      icon={ICONS.yes}
      intro="O teu voto ajuda a equipa a escolher as provas da época."
    >
      <VoteButtons raceId={raceId} section={section} />
    </Section>
  );
}
