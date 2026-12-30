/** How the page names and writes each board of the league. */

import { formatKm, formatMetres, formatNumber, formatPace, formatTime } from "../format.ts";
import { count } from "../labels.ts";

/** What a board counts. For a time, less is better. */
type BoardKind = "time" | "distance" | "climb" | "streak" | "runs";

interface Look {
  title: string;
  kind: BoardKind;
  help?: string;
  show: (value: number) => string;
}

const km = (metres: number) => formatKm(metres / 1000);
const EFFORT = "Tempo por km de esforço: cada 100 m de subida contam como 1 km.";

const BOARDS: Readonly<Record<string, Look>> = {
  distance: { title: "Mais quilómetros", kind: "distance", show: km },
  climb: {
    title: "Rei ou rainha da montanha",
    kind: "climb",
    help: "Desnível positivo.",
    show: formatMetres,
  },
  fastest_1k: { title: "Quilómetro mais rápido", kind: "time", show: formatTime },
  fastest_5k: { title: "5 km", kind: "time", show: formatTime },
  fastest_10k: { title: "10 km", kind: "time", show: formatTime },
  fastest_half: { title: "Meia maratona", kind: "time", show: formatTime },
  fastest_marathon: { title: "Maratona", kind: "time", show: formatTime },
  road_other: {
    title: "Outras distâncias de estrada",
    kind: "time",
    help: "Ritmo médio.",
    show: formatPace,
  },
  trail_short: { title: "Trail até 21 km", kind: "time", help: EFFORT, show: formatPace },
  trail_medium: { title: "Trail de 21 a 42 km", kind: "time", help: EFFORT, show: formatPace },
  trail_long: { title: "Trail de 42 a 80 km", kind: "time", help: EFFORT, show: formatPace },
  trail_ultra: { title: "Trail com mais de 80 km", kind: "time", help: EFFORT, show: formatPace },
  longest: { title: "Corrida mais longa", kind: "distance", show: km },
  runs: {
    title: "Mais corridas",
    kind: "runs",
    show: (value) => count(value, "corrida", "corridas"),
  },
  weeks: {
    title: "Semanas seguidas",
    kind: "streak",
    help: "Com pelo menos uma corrida.",
    show: (value) => count(value, "semana", "semanas"),
  },
  steepest: {
    title: "Corrida mais íngreme",
    kind: "climb",
    help: "Subida por quilómetro, a partir de 5 km.",
    show: (value) => `${formatMetres(value)}/km`,
  },
};

/** Return the look of a board. One that a newer server adds shows its key and its number. */
export function boardLook(key: string): Look {
  return BOARDS[key] ?? { title: key, kind: "runs", show: formatNumber };
}

/** Return how long the bar of a place is, from 0 to 1, next to the one of the first place. */
export function barOf(kind: BoardKind, value: number, first: number): number {
  const [part, whole] = kind === "time" ? [first, value] : [value, first];
  return whole > 0 ? Math.min(1, part / whole) : 0;
}
