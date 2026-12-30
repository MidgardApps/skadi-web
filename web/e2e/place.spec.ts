/** A click on a tab of a scrolled page shows the new page from its top, with nothing under the bar of the app. */

import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./fixtures.ts";
import { createTeam, createVault, person, signUp } from "./people.ts";

const TEAM = "nav[aria-label=Equipa] a";
const TABS = 'nav[aria-label="Gerir a equipa"] a';

/** Nothing may lie on top of it, and it may not be outside the screen (WCAG 2.4.11). */
async function expectUncovered(target: Locator, where: string): Promise<void> {
  await expect(async () => {
    const seen = await target.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const front = document.elementFromPoint(left + Math.min(width, 40) / 2, top + height / 2);
      return top >= 0 && front !== null && (element.contains(front) || front.contains(element));
    });
    expect(seen, where).toBe(true);
  }).toPass({ timeout: 5_000 });
}

const place = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Scroll as far as the page goes, up to a full screen, and say whether it moved. */
async function scrollDown(page: Page): Promise<number> {
  await page.evaluate(() => window.scrollTo(0, window.innerHeight));
  return place(page);
}

test("the title and the tabs stay in sight after a click on a scrolled page", async ({ browser }, {
  project,
}) => {
  const page = await person(browser);
  if (project.name === "desktop") {
    // A low window scrolls on every page.
    await page.setViewportSize({ width: 1280, height: 500 });
  }
  await signUp(page, `lugar-${project.name}-${Date.now()}@example.org`, "Ana");
  await createVault(page);
  const home = await createTeam(page, `Lugar ${project.name} ${Date.now()}`);
  const title = page.getByRole("heading", { level: 1 });
  const start = async () => {
    await page.goto(`${home}/gerir/criterios`);
    await expect(title).toHaveText("Critérios");
    await expect(page.getByRole("button", { name: "Próprias" })).toBeVisible();
    expect(await scrollDown(page)).toBeGreaterThan(100);
  };

  await start();
  const all = await page.locator(TABS).evaluateAll((links) => links.map((one) => one.textContent));
  expect(all.length).toBeGreaterThan(5);
  for (const name of all) {
    const tab = page.locator(TABS).filter({ hasText: new RegExp(`^${name}$`) });
    await scrollDown(page);
    // A tab that scrolled away takes the page back up, as a person would.
    await tab.click();
    await expect(tab).toHaveAttribute("aria-current", "page");
    await expect(title).toBeVisible();
    await expectUncovered(page.locator("header").first(), `${name}: the bar of the app`);
    await expectUncovered(title, `${name}: the title`);
    await expectUncovered(tab, `${name}: its tab`);
  }

  for (const name of await page.locator(TEAM).allTextContents()) {
    await start();
    const link = page.locator(TEAM).filter({ hasText: name }).first();
    await link.click();
    await expect(page).not.toHaveURL(/criterios/);
    await expectUncovered(title, `${name}: the title`);
    await expectUncovered(link, `${name}: its link`);
  }
});

test("going back returns to the same place", async ({ browser }, { project }) => {
  const page = await person(browser);
  await page.setViewportSize({ width: 1280, height: 500 });
  await signUp(page, `volta-${project.name}-${Date.now()}@example.org`, "Ana");
  await createVault(page);
  const home = await createTeam(page, `Volta ${project.name} ${Date.now()}`);
  await page.goto(`${home}/gerir/criterios`);
  await expect(page.getByRole("button", { name: "Próprias" })).toBeVisible();
  const before = await scrollDown(page);
  expect(before).toBeGreaterThan(100);
  const link = page.locator(TEAM).filter({ hasText: "Liga" }).first();
  await link.focus();
  expect(await place(page), "a focus in the bar moves nothing").toBe(before);
  // As with a hand. The click of Playwright can scroll before it.
  const { x, y, width, height } = (await link.boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2);
  await expect(page).toHaveURL(/liga/);
  await expect.poll(() => place(page)).toBe(0);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Próprias" })).toBeVisible();
  await expect.poll(() => place(page)).toBe(before);
});
