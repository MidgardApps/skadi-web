import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay, formatKm, formatMetres, formatPace, formatTime } from "../../format.ts";
import { SECTIONS } from "../../labels.ts";
import { courseOf } from "../../league/course.ts";
import { measure, type Measures } from "../../league/measure.ts";
import { readActivity } from "../../league/read.ts";
import { useAction, useServices } from "../context.tsx";
import { FilePicker } from "../parts/FilePicker.tsx";
import { Action, Form, Select, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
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
    const { points, totals } = await readActivity(file);
    setFound({ numbers: measure(points, totals), course: courseOf(points) });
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
      icon={ICONS.add}
      intro="O ficheiro é lido neste dispositivo e não sai daqui. Antes de enviar, vês o que vai."
    >
      {done ? <Message tone="good">A corrida está na liga.</Message> : null}
      {found ? (
        <Review found={found} onClose={close} />
      ) : (
        <Form
          onSubmit={() => open.act()}
          submit={open.busy ? "A ler…" : "Ler ficheiro"}
          icon={ICONS.runs}
          busy={open.busy}
          error={open.error}
        >
          <FilePicker
            label="Ficheiro da corrida"
            accept=".gpx,.fit,.tcx,.gz"
            help="GPX, FIT ou TCX. Exporta-o do Strava, do Suunto, do Garmin Connect ou de outra aplicação."
            file={file}
            onFile={setFile}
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
function Numbers({ numbers }: { numbers: Measures }) {
  const { day, distance_m, climb_m, descent_m, moving, elapsed, bests, splits } = numbers;
  const pace = (seconds: number) => formatPace(seconds / (distance_m / 1000));
  return (
    <>
      <Facts
        rows={[
          ["Dia", formatDay(day)],
          ["Distância", formatKm(distance_m / 1000)],
          ["Tempo total", `${formatTime(elapsed)}, ${pace(elapsed)}`],
          ["Tempo em movimento", `${formatTime(moving)}, ${pace(moving)}`],
          ["Subida", formatMetres(climb_m)],
          ["Descida", formatMetres(descent_m)],
          ...BESTS.map(([key, label]) => [label, best(bests[key])] as const),
        ]}
      />
      <Splits seconds={splits} />
    </>
  );
}

/** The time of each kilometre. A shorter bar is a faster one. */
function Splits({ seconds }: { seconds: readonly number[] }) {
  const slowest = Math.max(...seconds, 1);
  return seconds.length > 0 ? (
    <details className="rounded-lg border border-line p-3 text-sm">
      <summary className="font-medium text-ink">Tempo de cada quilómetro</summary>
      <ol className="space-y-1 pt-3">
        {seconds.map((split, index) => (
          <li key={index} className="flex items-center gap-3 text-ink tabular-nums">
            <span className="w-10 shrink-0 text-soft">{index + 1} km</span>
            <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-strong">
              <span
                className="block h-full rounded-full bg-accent"
                style={{ width: `${(split / slowest) * 100}%` }}
              />
            </span>
            <span className="w-20 shrink-0 text-right">{formatPace(split)}</span>
          </li>
        ))}
      </ol>
    </details>
  ) : null;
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
      icon={ICONS.send}
      busy={send.busy}
      error={send.error}
      extra={
        <Action icon={ICONS.upload} look="link" onClick={() => onClose(false)}>
          Escolher outro ficheiro
        </Action>
      }
    >
      <Numbers numbers={numbers} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="O que foi"
          icon={ICONS.medal}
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
            icon={ICONS.type}
            name="surface"
            defaultValue={hilly ? "trail" : "road"}
            options={Object.entries(SECTIONS)}
          />
        ) : null}
      </div>
      <p className="text-sm text-soft">
        {training
          ? "Enviamos os números de cima e o piso. O tempo de cada quilómetro, o mapa e a hora ficam neste dispositivo."
          : "Enviamos os números de cima e o mapa do percurso, que a equipa pode ver. O tempo de cada quilómetro fica neste dispositivo."}
      </p>
    </Form>
  );
}

/** Send a training without its course, or the run of a race with it. */
function useSend(
  { day, distance_m, climb_m, descent_m, moving, elapsed, bests }: Measures,
  track: Found["course"],
  race: string,
  onDone: () => void,
) {
  const { api } = useServices();
  const team_id = useTeam().id;
  const body = {
    day,
    distance_m,
    climb_m,
    descent_m,
    seconds: elapsed,
    moving_seconds: moving,
    ...bests,
  };
  return useAction(
    (form: FormData) =>
      race === TRAINING
        ? ask(
            api.POST("/api/v1/teams/{team_id}/league/runs", {
              params: { path: { team_id } },
              body: { ...body, surface: value(form, "surface") as Surface },
            }),
          )
        : ask(
            api.PUT("/api/v1/teams/{team_id}/league/races/{race_id}/me", {
              params: { path: { team_id, race_id: race } },
              body: { ...body, track },
            }),
          ),
    onDone,
  );
}
