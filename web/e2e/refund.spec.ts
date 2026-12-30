/** A refund from the request to the payment, and the circuit of its race. */

import type { Page } from "@playwright/test";

import { expect, expectAccessible, test } from "./fixtures.ts";
import {
  choose,
  createTeam,
  createVault,
  fillVault,
  invite,
  join,
  MARKED,
  person,
  press,
  section,
  signUp,
  unlock,
} from "./people.ts";

/** Draw a photo in the browser, as a phone would bring it. */
async function photo(page: Page): Promise<Buffer> {
  const address = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1800;
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#eef";
    pen.fillRect(0, 0, 2400, 1800);
    pen.fillStyle = "#223";
    pen.font = "120px sans-serif";
    pen.fillText("Recibo 18,50", 300, 900);
    return canvas.toDataURL("image/jpeg", 0.9);
  });
  return Buffer.from(address.slice(address.indexOf(",") + 1), "base64");
}

test("an athlete asks for a refund, and an admin pays it", async ({ browser }, { project }) => {
  const tag = `${project.name}-${Date.now()}`;
  const owner = await person(browser);
  const athlete = await person(browser);
  await signUp(owner, `tesouraria-${tag}@example.org`, "Ana");
  await createVault(owner);
  const home = await createTeam(owner, `Contas ${project.name}`);
  const race = await choose(owner, home, "Trail da Serra Alta");
  await invite(owner, home, `pagou-${tag}@example.org`);
  await join(athlete, `pagou-${tag}@example.org`, "Zé");
  await createVault(athlete);
  await fillVault(athlete);
  await athlete.goto(race);
  await press(section(athlete, "Inscrição"), "Quero ir");
  await expect(section(athlete, "A tua inscrição")).toBeVisible();
  await expect(section(athlete, "Reembolso")).toBeHidden();
  await owner.goto(`${race}/inscricoes`);
  await owner.getByLabel("Escolher todos").check();
  await press(owner, /^Aprovar \(1\)/);
  await expect(owner.getByText("Aprovado", { exact: true }).first()).toBeVisible();

  await test.step("the athlete seals the account and the receipt", async () => {
    await athlete.reload();
    const box = section(athlete, "Reembolso");
    await press(box, "Pedir reembolso");
    await unlock(athlete);
    await expect(box.getByLabel("Titular da conta")).toHaveValue(MARKED.name);
    await box.getByLabel("Valor em euros").fill("18,50");
    await box.getByLabel("IBAN").fill(MARKED.iban);
    await box.getByLabel("Recibo").setInputFiles({
      name: "recibo.jpg",
      mimeType: "image/jpeg",
      buffer: await photo(athlete),
    });
    await expectAccessible(athlete, "asking for a refund");
    await press(box, "Enviar pedido");
    await expect(box.getByText("Pedido", { exact: true })).toBeVisible();
    await expectAccessible(athlete, "an open refund");
  });

  await test.step("the admin opens the account and pays", async () => {
    await owner.goto(home);
    await owner.getByRole("link", { name: "Gerir", exact: true }).click();
    await owner.getByRole("link", { name: "Reembolsos" }).click();
    await press(owner, "Ver dados da conta de Zé");
    await unlock(owner);
    await press(owner, "Abrir");
    await expect(owner.getByText(MARKED.name)).toBeVisible();
    await expect(owner.getByText("PT61 9999 0231 2345 6789 0999 9")).toBeVisible();
    // The browser refuses a picture that is not one.
    const picture = owner.getByRole("img", { name: "Recibo" });
    await expect
      .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(1600);
    await expectAccessible(owner, "an opened account");
    await press(owner, "Aprovar");
    await press(owner, "Marcar como pago");
    await expect(owner.getByText("Pago", { exact: true })).toBeVisible();
  });

  await test.step("the athlete sees the payment and who opened the account", async () => {
    await athlete.reload();
    await expect(section(athlete, "Reembolso").getByText("Pago", { exact: true })).toBeVisible();
    await athlete.goto("/cofre/registo");
    await unlock(athlete);
    await expect(athlete.getByText("Ana: abriu os teus dados")).toBeVisible();
    await expect(athlete.getByText("Titular da conta, IBAN, Recibo").first()).toBeVisible();
  });

  await test.step("the race counts for a circuit of the team", async () => {
    await owner.goto(race);
    const box = section(owner, "Circuitos");
    await press(box, "Mudar os circuitos da equipa");
    await box.getByLabel("Circuitos da equipa").fill("Desafio da Serra");
    await expectAccessible(owner, "the circuits of a race");
    await press(box, "Guardar");
    await box.getByRole("link", { name: "Desafio da Serra" }).click();
    await expect(owner.getByRole("link", { name: "Trail da Serra Alta" })).toBeVisible();
    await expectAccessible(owner, "a circuit");
  });
});
