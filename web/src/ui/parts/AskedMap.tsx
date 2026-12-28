import { useEffect, useRef, useState } from "react";

import { buttonClass } from "./styles.ts";

type Maps = typeof import("../../map.ts");

/** A map that loads only after the person asks. `draw` must stay the same between two renders. */
export function AskedMap({
  label,
  draw,
}: {
  label: string;
  draw: (maps: Maps, element: HTMLElement) => () => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  // No tile is asked for before this: openstreetmap.org would see the address of the person.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!asked) {
      return undefined;
    }
    let remove = () => {};
    let gone = false;
    void import("../../map.ts").then((maps) => {
      if (!gone && element.current) {
        remove = draw(maps, element.current);
      }
    });
    return () => {
      gone = true;
      remove();
    };
  }, [asked, draw]);
  return asked ? (
    <div
      ref={element}
      role="application"
      aria-label={label}
      className="isolate h-72 w-full overflow-hidden rounded-lg border border-line"
    />
  ) : (
    <div className="space-y-2">
      <p className="text-sm text-soft">
        O mapa vem de openstreetmap.org, que fica a saber o teu endereço de rede quando o carregas.
      </p>
      <button type="button" className={buttonClass("quiet")} onClick={() => setAsked(true)}>
        Mostrar mapa
      </button>
    </div>
  );
}
