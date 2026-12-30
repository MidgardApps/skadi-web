/** The second factor against the real server: set it up, sign in with it, and get in without the phone. */

import type { Page } from "@playwright/test";

import { expect, expectAccessible, test } from "./fixtures.ts";
import {
  codeOf,
  createVault,
  PASSWORD,
  person,
  press,
  section,
  signUp,
  turnFactorOn,
  unlock,
} from "./people.ts";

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

/** Give the browser a device that keeps passkeys. Return what it keeps now. */
async function device(page: Page): Promise<() => Promise<(string | undefined)[]>> {
  const session = await page.context().newCDPSession(page);
  await session.send("WebAuthn.enable");
  const { authenticatorId } = await session.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      ctap2Version: "ctap2_1",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      hasPrf: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return async () => {
    const { credentials } = await session.send("WebAuthn.getCredentials", { authenticatorId });
    return credentials.map((row) => row.userHandle);
  };
}

test("a passkey is the second factor, and the one of the vault stays", async ({ browser }, {
  project,
}) => {
  const email = `chave-${project.name}-${Date.now()}@example.org`;
  const page = await person(browser);
  await signUp(page, email, "Ana");
  const kept = await device(page);
  await createVault(page);
  await page.goto("/cofre/seguranca");
  await unlock(page);
  await press(section(page, "Chave de acesso"), "Criar chave de acesso");
  await expect(page.getByText(/Este cofre abre com uma chave de acesso/)).toBeVisible();

  const box = section(page, "Segundo fator");
  await page.goto("/perfil/segundo-fator");
  await press(box, "Chave de acesso");
  await expectAccessible(page, "second factor, passkey");
  await box.getByLabel("Nome desta chave").fill("Telemóvel");
  await box.getByLabel("A tua palavra-passe").fill(PASSWORD);
  await press(box, "Criar chave de acesso");
  await press(box, "Já os guardei");
  await expect(box.getByText("Telemóvel", { exact: true })).toBeVisible();
  await expectAccessible(page, "second factor, methods");
  // With one user for both, the device would have replaced the passkey of the vault.
  const users = await kept();
  expect(users).toHaveLength(2);
  expect(new Set(users).size).toBe(2);

  await test.step("the vault still opens with its own passkey", async () => {
    await page.goto("/cofre");
    await press(page, "Abrir com chave de acesso");
    await expect(section(page, "Dados de inscrição")).toBeVisible();
  });

  await test.step("the passkey signs in", async () => {
    await page.goto("/perfil");
    await press(page, "Sair");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Palavra-passe").fill(PASSWORD);
    await press(page, "Entrar");
    await expect(page.getByRole("heading", { level: 1, name: "Segundo fator" })).toBeVisible();
    await expectAccessible(page, "second factor, sign-in with a passkey");
    await press(page, "Usar a chave de acesso");
    await expect(page.getByRole("link", { name: "Perfil", exact: true })).toBeVisible();
  });

  await test.step("the passkey confirms that the second factor goes", async () => {
    await page.goto("/perfil/segundo-fator");
    await press(box, "Desligar o segundo fator");
    await box.getByLabel("A tua palavra-passe").fill(PASSWORD);
    await press(box, "Desligar");
    await expect(box.getByRole("button", { name: "Ligar a aplicação" })).toBeVisible();
  });
});
