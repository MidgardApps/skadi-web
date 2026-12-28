/** Read GPX and TCX files. */

import { MOST_POINTS, NOT_READABLE, type Activity, type Point } from "./points.ts";

const ON_FOOT = /run|corrid|walk|caminh|hik|trail|other|foot|trek/i;

function childText(parent: Element, name: string): string {
  return [...parent.children].find((item) => item.localName === name)?.textContent.trim() ?? "";
}

function numberOf(text: string | null): number | null {
  const number = Number(text);
  return text && Number.isFinite(number) ? number : null;
}

/** Build a point, or nothing when it has no time. */
function pointOf(time: string, rest: Omit<Point, "time">): Point[] {
  const moment = Date.parse(time) / 1000;
  return Number.isFinite(moment) ? [{ time: moment, ...rest }] : [];
}

function gpxPoint(item: Element): Point[] {
  return pointOf(childText(item, "time"), {
    latitude: numberOf(item.getAttribute("lat")),
    longitude: numberOf(item.getAttribute("lon")),
    altitude: numberOf(childText(item, "ele")),
    metres: null,
  });
}

function tcxPoint(item: Element): Point[] {
  const place = [...item.children].find((child) => child.localName === "Position");
  return pointOf(childText(item, "Time"), {
    latitude: place ? numberOf(childText(place, "LatitudeDegrees")) : null,
    longitude: place ? numberOf(childText(place, "LongitudeDegrees")) : null,
    altitude: numberOf(childText(item, "AltitudeMeters")),
    metres: numberOf(childText(item, "DistanceMeters")),
  });
}

/** Say what kind of sport the file names. A file that names none is taken as a run. */
function sportOf(root: Document): string {
  const activity = root.getElementsByTagNameNS("*", "Activity")[0];
  const track = root.getElementsByTagNameNS("*", "trk")[0];
  return activity?.getAttribute("Sport") ?? (track ? childText(track, "type") : "");
}

/** Read the points of a GPX or TCX file. */
export function readXml(text: string): Activity {
  // A real export has no document type, and one could define entities that grow without end.
  if (/<!DOCTYPE/i.test(text)) {
    throw new Error(NOT_READABLE);
  }
  const root = new DOMParser().parseFromString(text.replace(/^\uFEFF/, "").trim(), "text/xml");
  const gpx = root.getElementsByTagNameNS("*", "trkpt");
  const found = gpx.length > 0 ? gpx : root.getElementsByTagNameNS("*", "Trackpoint");
  if (found.length > MOST_POINTS) {
    throw new Error(NOT_READABLE);
  }
  const points = [...found].flatMap(gpx.length > 0 ? gpxPoint : tcxPoint);
  const sport = sportOf(root);
  // Strava writes the kind as a number in older files. 9 is a run, and 10 a hike.
  return { points, onFoot: !sport || ON_FOOT.test(sport) || sport === "9" || sport === "10" };
}
