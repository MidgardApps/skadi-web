/** What the readers of activity files have in common. */

/** One moment of a run. An indoor run has no place, and some files have no height or distance. */
export interface Point {
  /** Seconds since 1970. */
  time: number;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  /** Metres since the start, as the watch counted them. */
  metres: number | null;
}

/** What the watch itself added up at the end of a run. */
export interface Totals {
  /** Seconds from the start to the end, with the pauses. */
  seconds: number | null;
  metres: number | null;
  climb: number | null;
  descent: number | null;
}

/** A file, read. Nothing else of it is kept. */
export interface Activity {
  points: Point[];
  /** Only a FIT file of one run has them. */
  totals: Totals | null;
  /** False for a ride, a swim, and everything else that nobody does on foot. */
  onFoot: boolean;
}

/** More than two days with a point every second. */
export const MOST_POINTS = 200_000;

export const NOT_READABLE = "O ficheiro não pôde ser lido. Exporta-o outra vez em GPX, FIT ou TCX.";
