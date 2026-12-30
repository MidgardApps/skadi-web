/** The second factor against the real server: set it up, sign in with it, and get in without the phone. */

import { expect, expectAccessible, test } from "./fixtures.ts";
import { codeOf, PASSWORD, person, press, section, signUp, turnFactorOn } from "./people.ts";

test("somebody signs in with the phone, and with a recovery code without it", async ({ browser }, {
  project,
}) => {
  const email = `fator-${project.name}-${Date.now()}@example.org`;
  const page = await person(browser);
  await signUp(page, email, "Ana");
  const box = section(page, "Segundo fator");
  const { key, used, codes } = await turnFactorOn(page, (where) =>
    expectAccessible(page, `second factor, ${where}`),
  );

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
