/** How the page names and writes each board of the league. */

import { formatKm, formatMetres, formatNumber, formatPace, formatTime } from "../format.ts";
import { count } from "../labels.ts";

interface Look {
  title: string;
  help?: string;
  show: (value: number) => string;
}

const km = (metres: number) => formatKm(metres / 1000);
const EFFORT = "Tempo por km de esforço: cada 100 m de subida contam como 1 km.";

const BOARDS: Readonly<Record<string, Look>> = {
  distance: { title: "Mais quilómetros", show: km },
  climb: { title: "Rei ou rainha da montanha", help: "Desnível positivo.", show: formatMetres },
  fastest_1k: { title: "Quilómetro mais rápido", show: formatTime },
  fastest_5k: { title: "5 km", show: formatTime },
  fastest_10k: { title: "10 km", show: formatTime },
  fastest_half: { title: "Meia maratona", show: formatTime },
  fastest_marathon: { title: "Maratona", show: formatTime },
  road_other: { title: "Outras distâncias de estrada", help: "Ritmo médio.", show: formatPace },
  trail_short: { title: "Trail até 21 km", help: EFFORT, show: formatPace },
  trail_medium: { title: "Trail de 21 a 42 km", help: EFFORT, show: formatPace },
  trail_long: { title: "Trail de 42 a 80 km", help: EFFORT, show: formatPace },
  trail_ultra: { title: "Trail com mais de 80 km", help: EFFORT, show: formatPace },
  longest: { title: "Corrida mais longa", show: km },
  runs: { title: "Mais corridas", show: (value) => count(value, "corrida", "corridas") },
  weeks: {
    title: "Semanas seguidas",
    help: "Com pelo menos uma corrida.",
    show: (value) => count(value, "semana", "semanas"),
  },
  steepest: {
    title: "Corrida mais íngreme",
    help: "Subida por quilómetro, a partir de 5 km.",
    show: (value) => `${formatMetres(value)}/km`,
  },
};

/** Return the look of a board. One that a newer server adds shows its key and its number. */
export function boardLook(key: string): Look {
  return BOARDS[key] ?? { title: key, show: formatNumber };
}
