/** A browser in English shows 1 PM in its own time fields. The app shows and keeps 24 hours. */

import { expect, test } from "./fixtures.ts";
import { chooseDate, createTeam, createVault, person, press, signUp } from "./people.ts";

test.use({ locale: "en-US" });

test("an afternoon has 24 hours in a browser in English", async ({ browser }, { project }) => {
  const page = await person(browser);
  await signUp(page, `horas-${project.name}-${Date.now()}@example.org`, "Ana");
  expect(await page.evaluate(() => navigator.language)).toBe("en-US");
  await createVault(page);
  const home = await createTeam(page, `Horas ${project.name} ${Date.now()}`);
  await page.goto(`${home}/provas/nova`);
  await page.getByLabel("Nome", { exact: true }).fill("Treino da tarde");
  const year = new Date().getFullYear() + 1;
  await chooseDate(page, "Data", `${year}-05-09`);
  const hours = page.getByLabel("Partida: hora");
  await expect(hours.locator("option")).toHaveCount(25);
  await hours.selectOption("13");
  await page.getByLabel("Partida: minuto").selectOption("45");
  await page.getByLabel("Concelho").fill("Lisboa");
  await page.getByLabel("Distrito").selectOption({ index: 1 });
  await page.getByLabel("Nome da distância").fill("Única");
  await page.getByLabel("Quilómetros").fill("10");
  await press(page, "Acrescentar fase");
  await page.getByLabel("Nome da fase").fill("Normal");
  await page.getByLabel("Preço (€)").fill("10");
  await chooseDate(page, "Abre", `${year}-01-02T09:05`);
  await chooseDate(page, "Fecha", `${year}-05-01T23:59`);
  await expect(page.locator("input[type=time], input[type=datetime-local]")).toHaveCount(0);
  await press(page, "Guardar prova");
  await expect(page.getByRole("heading", { level: 1, name: "Treino da tarde" })).toBeVisible();
  const content = page.locator("#content");
  await expect(content.getByText(/13:45/).first()).toBeVisible();
  await expect(content.getByText(/23:59/).first()).toBeVisible();
  await expect(content.getByText(/\b[AP]M\b/)).toHaveCount(0);
});
