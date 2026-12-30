/** The climb of a distance, next to its name. Trail athletes choose by it, so there a gap is said. */

import { formatKm, formatMetres, formatNumber } from "./format.ts";

type Gain = number | null | undefined;

interface Length {
  distance_km: number;
  elevation_gain_m?: Gain;
}

/** Say the climb, such as "D+ 900 m". Outside of trail, an unknown climb says nothing. */
export function climbText(gain: Gain, eventType: string | undefined): string {
  if (gain) {
    return `D+ ${formatMetres(gain)}`;
  }
  return eventType === "trail" ? "D+ por anunciar" : "";
}

/** Join a distance and its climb, such as "Trail Longo · D+ 900 m". */
export function withClimb(name: string, gain: Gain, eventType: string | undefined): string {
  return [name, climbText(gain, eventType)].filter(Boolean).join(" · ");
}

/** Say all distances of a race in one line, each with its climb: "15 km (D+ 600 m) · 30 km (D+ 1500 m)". */
export function distancesText(distances: readonly Length[], eventType: string): string {
  const sorted = [...distances].sort((a, b) => a.distance_km - b.distance_km);
  if (sorted.length === 0) {
    return "Distâncias por anunciar";
  }
  if (sorted.some((item) => item.elevation_gain_m)) {
    const each = sorted.map(({ distance_km: km, elevation_gain_m: gain }) =>
      gain ? `${formatKm(km)} (${climbText(gain, eventType)})` : formatKm(km),
    );
    return [...new Set(each)].join(" · ");
  }
  const lengths = [...new Set(sorted.map((item) => formatNumber(item.distance_km)))];
  return withClimb(`${lengths.join(" · ")} km`, null, eventType);
}
