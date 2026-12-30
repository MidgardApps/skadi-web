/** What every page has to pass, on four screens and in both themes. */

import type { Page } from "@playwright/test";

import { expect, expectAccessible } from "./fixtures.ts";

const WIDTHS = [320, 360, 768, 1440];
const SHOTS = process.env.SHOTS;

/**
 * Find texts that break into lines long before the edge of their card. Next to something else, such as a
 * button, a text is narrow on purpose, so only texts with a line of their own count.
 */
function narrowTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const inner = (box: Element) => {
      const { paddingLeft, paddingRight } = getComputedStyle(box);
      return box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    };
    const own = (text: Element, card: Element) => {
      for (let box = text.parentElement; box && box !== card; box = box.parentElement) {
        if (!["block", "list-item", "contents"].includes(getComputedStyle(box).display)) {
          return false;
        }
      }
      return true;
    };
    return [...document.querySelectorAll("#content section p, #content section li")].flatMap(
      (text) => {
        const card = text.closest("section")!;
        const lines = text.clientHeight / parseFloat(getComputedStyle(text).lineHeight);
        const share = text.clientWidth / inner(card);
        return lines > 1.5 && share < 0.85 && own(text, card)
          ? [`${Math.round(share * 100)} %: ${text.textContent.slice(0, 60)}`]
          : [];
      },
    );
  });
}

/** Check the page as it is, at every width and in both themes. */
export async function review(page: Page, name: string): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const where = `${name} ${width} ${colorScheme}`;
      // The page stays where the last click left it. The bar on top hides a link of a page that is half scrolled.
      await page.evaluate(() => window.scrollTo(0, 0));
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect.soft(wide, `${where}: wider than the screen`).toBeLessThanOrEqual(0);
      expect.soft(await narrowTexts(page), `${where}: text does not fill its card`).toEqual([]);
      await expectAccessible(page, where);
      if (SHOTS) {
        await page.screenshot({
          path: `${SHOTS}/${name}-${width}-${colorScheme}.png`,
          fullPage: true,
        });
      }
    }
  }
}
