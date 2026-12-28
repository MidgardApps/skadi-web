/** Leaflet maps. Pages load this file only when they show one. */

import L from "leaflet";
import "leaflet/dist/leaflet.css";

interface Spot {
  latitude: number;
  longitude: number;
  /** An exact start line gets a near view. The middle of a municipality gets a wide one. */
  exact: boolean;
  label: string;
}

function addTiles(map: L.Map): void {
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);
}

/** Show a place, and return the way to remove the map. */
export function showSpot(
  element: HTMLElement,
  { latitude, longitude, exact, label }: Spot,
): () => void {
  const map = L.map(element, { scrollWheelZoom: false }).setView(
    [latitude, longitude],
    exact ? 14 : 10,
  );
  addTiles(map);
  const text = document.createElement("span");
  text.textContent = label;
  L.circleMarker([latitude, longitude], {
    radius: exact ? 9 : 22,
    className: "race-marker",
    fillOpacity: exact ? 0.9 : 0.35,
  })
    .bindPopup(text)
    .addTo(map);
  return () => {
    map.remove();
  };
}

/** Show the course of a race, and return the way to remove the map. */
export function showCourse(
  element: HTMLElement,
  course: readonly (readonly [number, number])[],
): () => void {
  const map = L.map(element, { scrollWheelZoom: false });
  addTiles(map);
  const drawn = L.polyline(
    course.map(([latitude, longitude]) => L.latLng(latitude, longitude)),
    { className: "race-course", weight: 4 },
  ).addTo(map);
  map.fitBounds(drawn.getBounds(), { padding: [16, 16] });
  return () => {
    map.remove();
  };
}
