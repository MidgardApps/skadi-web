/** The second factor against the real server: set it up, sign in with it, and get in without the phone. */

import { createHmac } from "node:crypto";

import { expect, expectAccessible, test } from "./fixtures.ts";
import { PASSWORD, person, press, section, signUp } from "./people.ts";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** What an authenticator app shows (RFC 6238). `ahead` counts steps of 30 seconds, because each code works once. */
function codeOf(key: string, ahead = 0): string {
  const bits = [...key.replace(/\s/g, "")]
    .map((letter) => LETTERS.indexOf(letter).toString(2).padStart(5, "0"))
    .join("");
  const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + ahead));
  const digest = createHmac("sha1", secret).update(step).digest();
  const at = (digest.at(-1) ?? 0) & 15;
  return String((digest.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

test("somebody signs in with the phone, and with a recovery code without it", async ({ browser }, {
  project,
}) => {
  const email = `fator-${project.name}-${Date.now()}@example.org`;
  const page = await person(browser);
  await signUp(page, email, "Ana");
  await page.goto("/perfil/segundo-fator");
  const box = section(page, "Segundo fator");
  await box.getByLabel("A tua palavra-passe").fill(PASSWORD);
  await press(box, "Ligar o segundo fator");
  await expect(box.getByRole("img", { name: "Imagem para a aplicação de códigos" })).toBeVisible();
  await expectAccessible(page, "second factor, set up");
  const key = await box.locator("code").innerText();
  const used = codeOf(key);
  await box.getByLabel("Código da aplicação").fill(used);
  await press(box, "Confirmar");
  const shown = box.getByRole("list", { name: "Códigos de recuperação" }).getByRole("listitem");
  await expect(shown).toHaveCount(10);
  const codes = await shown.allInnerTexts();
  await expectAccessible(page, "second factor, recovery codes");
  await press(box, "Já os guardei");
  await expect(box.getByText("Restam 10 códigos de recuperação.")).toBeVisible();

  const passwordStep = async () => {
    await page.goto("/perfil");
    await press(page, "Sair");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Palavra-passe").fill(PASSWORD);
    await press(page, "Entrar");
    await expect(page.getByRole("heading", { level: 1, name: "Segundo fator" })).toBeVisible();
  };
  const signedIn = () =>
    expect(page.getByRole("link", { name: "Perfil", exact: true })).toBeVisible();

  await passwordStep();
  await expect(page.getByLabel("Código da aplicação")).toBeFocused();
  await expectAccessible(page, "second factor, sign-in");
  await page.getByLabel("Código da aplicação").fill(used);
  await press(page, "Entrar");
  // The code that turned the factor on does not work again.
  await expect(page.getByText(/O código não está certo/).first()).toBeVisible();
  await page.getByLabel("Código da aplicação").fill(codeOf(key, 1));
  await press(page, "Entrar");
  await signedIn();

  await passwordStep();
  await press(page, "Usar um código de recuperação");
  await page.getByLabel("Código de recuperação").fill(codes[0] ?? "");
  await press(page, "Entrar");
  await signedIn();
  await page.goto("/perfil/segundo-fator");
  await expect(box.getByText("Restam 9 códigos de recuperação.")).toBeVisible();
});
