/** What an athlete ran: a distance of the race, or one that the athlete describes. */

import type { Schemas } from "../../api/client.ts";
import { formatKm } from "../../format.ts";
import { courseOf, type Course } from "../../resultEntry.ts";
import { Input, numeric, Select, value } from "../parts/Form.tsx";

type Result = Schemas["ResultView"];
export type Distances = NonNullable<Schemas["RaceView"]["facts"]["distances"]>;

/** Choose a distance of the race, or describe one when the race has none. */
export function CourseFields({ distances, own }: { distances: Distances; own?: Result }) {
  if (distances.length > 0) {
    const chosen = distances.find((item) => item.distance_km === own?.distance_km) ?? distances[0];
    return (
      <Select
        label="Distância"
        name="distance"
        defaultValue={chosen?.id}
        options={distances.map((item) => [item.id, `${item.name} (${formatKm(item.distance_km)})`])}
      />
    );
  }
  return (
    <>
      <Input
        label="Distância (km)"
        name="km"
        type="number"
        step="0.01"
        min="0.1"
        required
        defaultValue={own?.distance_km}
      />
      <Input
        label="Desnível positivo (m)"
        name="gain"
        type="number"
        min="0"
        defaultValue={own?.elevation_gain_m ?? ""}
      />
    </>
  );
}

/** Read the distance that the form says. */
export function readCourse(form: FormData, distances: Distances): Course {
  const chosen = distances.find((item) => item.id === value(form, "distance"));
  return chosen
    ? courseOf(chosen)
    : {
        distance_name: "",
        distance_km: numeric(form, "km") ?? 0,
        elevation_gain_m: numeric(form, "gain"),
      };
}
