import { useCallback } from "react";

import type { Schemas } from "../../api/client.ts";
import { safeHref } from "../../urls.ts";
import { AskedMap } from "../parts/AskedMap.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";

/** Where the race starts, on a map. */
export function Spot({ facts }: { facts: Schemas["RaceView"]["facts"] }) {
  const { latitude, longitude, name } = facts;
  const exact = facts.coords_precision === "exact";
  const draw = useCallback(
    (maps: typeof import("../../map.ts"), element: HTMLElement) =>
      latitude == null || longitude == null
        ? () => {}
        : maps.showSpot(element, { latitude, longitude, exact, label: name }),
    [latitude, longitude, exact, name],
  );
  if (latitude == null || longitude == null) {
    return null;
  }
  const route = safeHref(`https://www.openstreetmap.org/directions?to=${latitude}%2C${longitude}`)!;
  return (
    <Section
      icon={ICONS.district}
      title="Local"
      intro={
        exact
          ? "O ponto marca a partida."
          : "O círculo marca o concelho. O organizador ainda não disse onde é a partida."
      }
    >
      <AskedMap label={`Mapa de ${name}`} draw={draw} />
      <a href={route} target="_blank" rel="noopener noreferrer" className={buttonClass("link")}>
        Como chegar
      </a>
    </Section>
  );
}
