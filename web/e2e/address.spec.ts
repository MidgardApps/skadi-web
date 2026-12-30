/** A person joins without a name, and the admins see the address only while the person wants it. */

import type { Page } from "@playwright/test";

import { expect, expectAccessible, test } from "./fixtures.ts";
import { createTeam, createVault, invite, join, person, press, section, signUp } from "./people.ts";

/** Open the team page and return everything that the API answered. */
async function answers(page: Page, home: string): Promise<string> {
  const found: Promise<string>[] = [];
  const keep = (reply: Awaited<ReturnType<Page["waitForResponse"]>>) => {
    if (new URL(reply.url()).pathname.startsWith("/api/")) {
      found.push(reply.text().catch(() => ""));
    }
  };
  page.on("response", keep);
  await page.goto(`${home}/membros`);
  await expect(section(page, "Pessoas").getByText(/^Atleta \d{5}$/)).toBeVisible();
  await page.waitForLoadState("networkidle");
  page.off("response", keep);
  return (await Promise.all(found)).join("\n");
}

test("a member without a name shows the address to the admins, and hides it again", async ({
  browser,
}, { project }) => {
  const tag = `${project.name}-${Date.now()}`;
  const address = `sem-nome-${tag}@example.org`;
  const admin = await person(browser);
  const athlete = await person(browser);
  await signUp(admin, `chefe-${tag}@example.org`, "Ana");
  await createVault(admin);
  const home = await createTeam(admin, `Moradas ${tag}`);
  await invite(admin, home, address);
  await join(athlete, address, "");

  const before = await answers(admin, home);
  expect(before).toContain("Atleta ");
  expect(before).not.toContain(address);

  await athlete.goto("/perfil/visibilidade");
  const box = section(athlete, "O meu e-mail");
  await box.getByLabel("Li e aceito mostrar o e-mail").check();
  await expectAccessible(athlete, "address");
  await press(box, "Mostrar aos administradores");
  await expect(box.getByText("Os administradores veem o teu e-mail.")).toBeVisible();
  expect(await answers(admin, home)).toContain(address);
  await expect(section(admin, "Pessoas").getByText(address)).toBeVisible();

  await press(box, "Esconder o e-mail");
  await expect(box.getByText("Os administradores veem o teu e-mail.")).toBeHidden();
  expect(await answers(admin, home)).not.toContain(address);
});
