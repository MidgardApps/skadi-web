/** The league, with real files: what a training sends, what a race shows, and what leaving deletes. */

import type { Page } from "@playwright/test";

import { expect, expectAccessible, test } from "./fixtures.ts";
import {
  choose,
  createTeam,
  createVault,
  invite,
  join,
  person,
  press,
  section,
  signUp,
} from "./people.ts";

const RACE = "Corrida do Próprio Dia";
const BRING = "Juntar uma corrida";
const DAY = 86_400_000;

/** Write the file of a watch: a run to the north-east from Sintra, with the heart rate in each point. */
function gpx(day: Date, metres: number, metresPerSecond: number): Buffer {
  const start = Date.parse(`${day.toISOString().slice(0, 10)}T09:00:00Z`);
  const points = Array.from({ length: Math.round(metres / metresPerSecond / 5) + 1 }, (_, at) => {
    const metresSoFar = at * 5 * metresPerSecond;
    const north = 38.8 + (0.8 * metresSoFar) / 111_195;
    const east = -9.38 + (0.6 * metresSoFar) / (111_195 * Math.cos((38.8 * Math.PI) / 180));
    const time = new Date(start + at * 5000).toISOString();
    return (
      `<trkpt lat="${north.toFixed(6)}" lon="${east.toFixed(6)}"><ele>${100 + (at % 60)}</ele>` +
      `<time>${time}</time><extensions><hr>151</hr></extensions></trkpt>`
    );
  });
  return Buffer.from(
    `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${points.join("")}</trkseg></trk></gpx>`,
  );
}

/** Choose a file and read it on the device. */
async function read(page: Page, name: string, buffer: Buffer): Promise<void> {
  const box = section(page, BRING);
  await box
    .getByLabel("Ficheiro da corrida")
    .setInputFiles({ name, mimeType: "application/gpx+xml", buffer });
  await press(box, "Ler ficheiro");
  await expect(box.getByText("Distância:")).toBeVisible();
}

/** Send the run that is on the page, and return what left the device. */
async function send(page: Page): Promise<Record<string, unknown>> {
  const waiting = page.waitForRequest(
    (request) => request.url().includes("/league/") && request.method() !== "GET",
  );
  await press(section(page, BRING), "Enviar para a liga");
  const body = (await waiting).postDataJSON() as Record<string, unknown>;
  await expect(section(page, BRING).getByText("A corrida está na liga.")).toBeVisible();
  return body;
}

test("a member brings a training and a race, and leaves", async ({ browser }, { project }) => {
  const tag = `${project.name}-${Date.now()}`;
  const owner = await person(browser);
  const athlete = await person(browser);
  await signUp(owner, `liga-${tag}@example.org`, "Ana");
  await createVault(owner);
  const home = await createTeam(owner, `Liga ${project.name}`);
  const race = await choose(owner, home, RACE);
  await invite(owner, home, `corre-${tag}@example.org`);
  await join(athlete, `corre-${tag}@example.org`, "Zé");
  await athlete.goto(race);
  await press(section(athlete, "Inscrição"), "Quero ir");
  await owner.goto(`${race}/inscricoes`);
  await owner.getByLabel("Escolher todos").check();
  await press(owner, /^Aprovar \(1\)/);
  await press(owner, /^Marcar como inscritos \(1\)/);
  await expect(owner.getByText("Inscrito", { exact: true }).first()).toBeVisible();

  await test.step("the athlete reads the text and joins", async () => {
    await athlete.goto(`${home}/liga`);
    await expect(section(athlete, BRING)).toBeHidden();
    const box = section(athlete, "Entrar na liga");
    await box.getByLabel("Li e aceito").check();
    await expectAccessible(athlete, "league, before joining");
    await press(box, "Entrar");
    await expect(section(athlete, BRING)).toBeVisible();
  });

  await test.step("a training sends numbers only", async () => {
    await read(athlete, "treino.gpx", gpx(new Date(Date.now() - 2 * DAY), 6000, 2.5));
    await expectAccessible(athlete, "league, before sending");
    const body = await send(athlete);
    expect(Object.keys(body).sort()).toEqual([
      "best_1k",
      "best_5k",
      "climb_m",
      "day",
      "descent_m",
      "distance_m",
      "moving_seconds",
      "seconds",
      "surface",
    ]);
    const boards = section(athlete, "Classificações");
    // One board at a time, and the own place on top of it.
    await expect(boards.getByRole("listitem").filter({ hasText: "Zé (tu)" })).toContainText("6 km");
    await press(boards, /^Quilómetro mais rápido/);
    await expect(boards.getByRole("heading", { name: "Quilómetro mais rápido" })).toBeVisible();
  });

  await test.step("a race of today is proposed, and its course is for the team", async () => {
    await read(athlete, "prova.gpx", gpx(new Date(), 10_050, 3));
    await expect(athlete.getByLabel("O que foi")).toHaveValue(/.+/);
    expect(await send(athlete)).toHaveProperty("track");
    await owner.goto(`${race}/resultados`);
    const box = section(owner, "Percurso");
    await expect(box.getByRole("combobox")).toContainText("Zé");
    await press(box, "Mostrar mapa");
    await expect(box.locator(".race-course")).toBeVisible();
    await expectAccessible(owner, "course");
  });

  await test.step("an admin takes a run out of the boards, and the athlete reads why", async () => {
    await owner.goto(`${home}/liga?tipo=provas`);
    await expect(section(owner, "Classificações").getByText("Zé").first()).toBeVisible();
    await owner.getByLabel("Atleta").selectOption({ label: "Zé" });
    const row = owner.getByRole("listitem").filter({ hasText: RACE });
    await press(row, "Não conta");
    await row.getByLabel(/^Porque não conta/).fill("O percurso foi cortado.");
    await expectAccessible(owner, "league, for an admin");
    await press(row, "Tirar das classificações");
    await expect(owner.getByText("Ainda não há corridas aqui")).toBeVisible();
    await athlete.reload();
    await expect(athlete.getByText("O percurso foi cortado.")).toBeVisible();
  });

  await test.step("leaving deletes everything", async () => {
    await press(athlete, "Sair e apagar");
    await expect(section(athlete, "Entrar na liga")).toBeVisible();
    await expect(athlete.getByText("Ainda não há corridas aqui")).toBeVisible();
    await expect(athlete.getByText(/^Sem corridas em/)).toBeVisible();
  });
});
