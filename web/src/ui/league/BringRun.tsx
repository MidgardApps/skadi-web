import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay, formatKm, formatMetres, formatPace, formatTime } from "../../format.ts";
import { SECTIONS } from "../../labels.ts";
import { courseOf } from "../../league/course.ts";
import { measure, type Measures } from "../../league/measure.ts";
import { readActivity } from "../../league/read.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, Select, value } from "../parts/Form.tsx";
import { Facts, Section } from "../parts/Page.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";

type Card = Schemas["SeasonCard"];
type Surface = Schemas["TrainingBody"]["surface"];

/** A file that was read. The course is sent only for a race. */
interface Found {
  numbers: Measures;
  course: [number, number][];
}

const TRAINING = "";
/** Metres up for each kilometre, from which a run is probably a trail. */
const HILLY = 25;
const DAY = 86_400_000;

const BESTS = [
  ["best_1k", "Melhor km"],
  ["best_5k", "Melhores 5 km"],
  ["best_10k", "Melhores 10 km"],
  ["best_half", "Melhor meia maratona"],
  ["best_marathon", "Melhor maratona"],
] as const;

/** Read a file of a watch, show what it says, and send only that. */
export function BringRun() {
  const [found, setFound] = useState<Found | null>(null);
  const [done, setDone] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const open = useAction(async () => {
    if (!file) {
      throw new Error("Escolhe um ficheiro.");
    }
    const { points } = await readActivity(file);
    setFound({ numbers: measure(points), course: courseOf(points) });
    setDone(false);
  });
  const close = (sent: boolean) => {
    setFound(null);
    setFile(null);
    setDone(sent);
  };
  return (
    <Section
      title="Juntar uma corrida"
      intro="O ficheiro é lido neste dispositivo e não sai daqui. Antes de enviar, vês o que vai."
    >
      {done ? <Message tone="good">A corrida está na liga.</Message> : null}
      {found ? (
        <Review found={found} onClose={close} />
      ) : (
        <Form
          onSubmit={() => open.act()}
          submit={open.busy ? "A ler…" : "Ler ficheiro"}
          busy={open.busy}
          error={open.error}
        >
          <Input
            label="Ficheiro da corrida"
            name="file"
            type="file"
            accept=".gpx,.fit,.tcx,.gz"
            help="GPX, FIT ou TCX. Exporta-o do Strava, do Suunto, do Garmin Connect ou de outra aplicação."
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </Form>
      )}
    </Section>
  );
}

function Review({ found, onClose }: { found: Found; onClose: (sent: boolean) => void }) {
  const { read } = useServices();
  const season = useQuery(read.season(useTeam().id, Number(found.numbers.day.slice(0, 4))));
  return (
    <Loaded query={season}>
      {(cards) => (
        <ReviewForm
          found={found}
          races={cards.filter((card) => ran(card, found.numbers.day))}
          onClose={onClose}
        />
      )}
    </Loaded>
  );
}

/** Tell whether the member had a place in a race on this day, or on the one before. */
function ran({ race, mine }: Card, day: string): boolean {
  const days = (Date.parse(day) - Date.parse(race.start_date)) / DAY;
  return (days === 0 || days === 1) && ["enrolled", "confirmed"].includes(mine?.status ?? "");
}

/** The numbers of a run, as the member reads them before sending. */
function Numbers({ numbers, race }: { numbers: Measures; race: boolean }) {
  const { day, distance_m, climb_m, moving, elapsed, bests } = numbers;
  const seconds = race ? elapsed : moving;
  return (
    <Facts
      rows={[
        ["Dia", formatDay(day)],
        ["Distância", formatKm(distance_m / 1000)],
        ["Subida", formatMetres(climb_m)],
        [race ? "Tempo total" : "Tempo em movimento", formatTime(seconds)],
        ["Ritmo", formatPace(seconds / (distance_m / 1000))],
        ...BESTS.map(([key, label]) => [label, best(bests[key])] as const),
      ]}
    />
  );
}

/** Return the time over a distance, or nothing for a run that is shorter. */
function best(seconds: number | undefined): string {
  return seconds ? formatTime(seconds) : "";
}

function ReviewForm({
  found: { numbers, course },
  races,
  onClose,
}: {
  found: Found;
  races: readonly Card[];
  onClose: (sent: boolean) => void;
}) {
  // Without a place, such as on a treadmill, it cannot be the race.
  const possible = course.length > 1 ? races : [];
  const [race, setRace] = useState(possible[0]?.race.id ?? TRAINING);
  const training = race === TRAINING;
  const send = useSend(numbers, course, race, () => onClose(true));
  const hilly = numbers.climb_m / (numbers.distance_m / 1000) >= HILLY;
  return (
    <Form
      onSubmit={send.act}
      submit="Enviar para a liga"
      busy={send.busy}
      error={send.error}
      extra={
        <Action look="link" onClick={() => onClose(false)}>
          Escolher outro ficheiro
        </Action>
      }
    >
      <Numbers numbers={numbers} race={!training} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="O que foi"
          value={race}
          onChange={(event) => setRace(event.target.value)}
          options={[
            ...possible.map((card) => [card.race.id, `Prova: ${card.race.name}`] as const),
            [TRAINING, "Treino"],
          ]}
        />
        {training ? (
          <Select
            label="Piso"
            name="surface"
            defaultValue={hilly ? "trail" : "road"}
            options={Object.entries(SECTIONS)}
          />
        ) : null}
      </div>
      <p className="max-w-prose text-sm text-soft">
        {training
          ? "Enviamos só estes números e o piso. O mapa e a hora ficam neste dispositivo."
          : "Enviamos estes números e o mapa do percurso, que a equipa pode ver."}
      </p>
    </Form>
  );
}

/** Send a training without its course, or the run of a race with it. */
function useSend(
  { day, distance_m, climb_m, moving, elapsed, bests }: Measures,
  track: Found["course"],
  race: string,
  onDone: () => void,
) {
  const { api } = useServices();
  const team_id = useTeam().id;
  const body = { day, distance_m, climb_m, ...bests };
  return useAction(
    (form: FormData) =>
      race === TRAINING
        ? ask(
            api.POST("/api/v1/teams/{team_id}/league/runs", {
              params: { path: { team_id } },
              body: { ...body, seconds: moving, surface: value(form, "surface") as Surface },
            }),
          )
        : ask(
            api.PUT("/api/v1/teams/{team_id}/league/races/{race_id}/me", {
              params: { path: { team_id, race_id: race } },
              body: { ...body, seconds: elapsed, track },
            }),
          ),
    onDone,
  );
}
