/**
 * The pages of an app admin, in a real browser, with the answers of the real API. Only a command on the
 * server makes an app admin, so docker-compose.e2e.yml runs it, as an operator would.
 */

import { expect, test } from "./fixtures.ts";
import {
  accept,
  codeOf,
  createTeam,
  createVault,
  invite,
  MARKED,
  PASSWORD,
  person,
  press,
  section,
  signIn,
  signUp,
  turnFactorOn,
} from "./people.ts";
import { review } from "./review.ts";

test("an app admin invites, blocks, and chooses a model, with a code each time", async ({
  browser,
}, { project }) => {
  test.setTimeout(400_000);
  const mark = `${project.name}-${Date.now()}`;
  const runner = await person(browser);
  await signUp(runner, `bernardo-${mark}@example.org`, "Bernardo");

  const email = `chefe-${project.name}@example.org`;
  const page = await person(browser);
  await accept(page, email);
  await signIn(page, email);
  // Without a second factor there is only the way to turn it on.
  await page.goto("/administracao");
  await expect(page.getByText(/Para isso, liga o segundo fator/)).toBeVisible();
  await review(page, "administracao-sem-fator");
  const { key, codes } = await turnFactorOn(page, (where) =>
    review(page, `segundo-fator-${where.replace(" ", "-")}`),
  );
  const prove = async (scope: ReturnType<typeof section>) => {
    await scope.getByLabel("A tua palavra-passe").fill(PASSWORD);
    await scope.getByLabel("Código da aplicação ou de recuperação").fill(codes.shift() ?? "");
  };
  await createVault(page);
  const home = await createTeam(page, `Trilhos ${mark}`);
  await invite(page, home, `eva-${mark}@example.org`);

  await page.goto("/perfil");
  await press(page, "Sair");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Palavra-passe").fill(PASSWORD);
  await press(page, "Entrar");
  await page.getByLabel("Código da aplicação").fill(codeOf(key, 1));
  await press(page, "Entrar");
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.locator("#content").getByRole("link", { name: "Administração" }).click();

  const asked = section(page, "Convidar alguém");
  await press(asked, "Convidar");
  await asked.getByLabel("E-mail").fill(`duarte-${mark}@example.org`);
  await asked.getByLabel("Nome (opcional)").fill("Duarte");
  await prove(asked);
  await press(asked, "Enviar convite");
  await expect(asked.getByText("O convite já vai a caminho.")).toBeVisible();

  const accounts = section(page, "Contas");
  await accounts.getByLabel("Procurar por nome ou e-mail").fill(mark);
  await expect(accounts.getByText("2 contas")).toBeVisible();
  await expect(accounts.getByText("Por confirmar")).toBeVisible();
  await review(page, "administracao-contas");
  await press(accounts, "Bloquear Bernardo");
  await review(page, "administracao-bloquear");
  await prove(accounts);
  await accounts.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(accounts.getByText("Bloqueada")).toBeVisible();
  await runner.goto("/perfil");
  await expect(runner.getByRole("button", { name: "Entrar" })).toBeVisible();

  await page.goto("/administracao/convites");
  await expect(page.getByText(`eva-${mark}@example.org`)).toBeVisible();
  await review(page, "administracao-convites");

  await page.goto("/administracao/modelos");
  const model = page.getByRole("region", { name: /^(Escolher um|Mudar o) modelo$/ });
  await model.getByLabel("Chave do fornecedor").fill(MARKED.model);
  await prove(model);
  await press(model, "Guardar modelo");
  await expect(page.getByText("Ligado", { exact: true })).toBeVisible();
  await review(page, "administracao-modelos");

  await page.goto("/administracao/estado");
  await expect(page.getByText("Bloqueou a conta: Bernardo").first()).toBeVisible();
  await review(page, "administracao-estado");
});
