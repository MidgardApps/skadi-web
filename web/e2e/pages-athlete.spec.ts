/** The pages of an athlete, who has no admin pages: the same checks as for an admin. */

import { expect, test } from "./fixtures.ts";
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
import { review } from "./review.ts";

const CANDIDATE = "Trail da Serra Alta";
const CHOSEN = "Corrida do Rio";

test("every page of an athlete fits, is accessible, and offers nothing to manage", async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const tag = Date.now();
  const owner = await person(browser);
  const page = await person(browser);
  await signUp(owner, `dona-paginas-${tag}@example.org`, "Ana");
  await createVault(owner);
  const home = await createTeam(owner, "Lebres do Vale");
  await invite(owner, home, `atleta-paginas-${tag}@example.org`);
  await choose(owner, home, CANDIDATE, "candidate");
  await choose(owner, home, CHOSEN);
  await join(page, `atleta-paginas-${tag}@example.org`, "Zé");
  const visit = async (path: string, name: string, ready: string | RegExp) => {
    await page.goto(path);
    await expect(page.getByText(ready).first()).toBeVisible();
    await review(page, name);
  };

  await visit(home, "atleta-epoca", CHOSEN);
  await expect(page.getByRole("link", { name: "Gerir", exact: true })).toHaveCount(0);

  await test.step("the athlete votes on a candidate, and sees no score", async () => {
    await page.getByRole("button", { name: "Em votação" }).click();
    await expect(page.getByRole("link", { name: CANDIDATE })).toBeVisible();
    await press(page, "Quero ir");
    await expect(page.getByText("1 pessoa quer ir")).toBeVisible();
    await expect(page.getByText(/Pontuação/)).toHaveCount(0);
    await review(page, "atleta-votar");
    const scores = await page.request.get(`/api/v1/${home.replace("/equipas", "teams")}/ranking`);
    expect(scores.status()).toBe(403);
    await page.getByRole("link", { name: CANDIDATE }).click();
    await expect(section(page, "Gostavas de ir?")).toBeVisible();
    await review(page, "atleta-prova");
  });

  await test.step("after a race, the athlete says whether to come back", async () => {
    // No race of the test calendar is over. So the answer for this year is the one of the year of the race, which
    // is in 45 days, and says that it waits for an opinion.
    const thisYear = String(new Date().getFullYear());
    const raceYear = String(new Date(Date.now() + 45 * 86_400_000).getFullYear());
    await page.route("**/season?*", async (route) => {
      const address = new URL(route.request().url());
      if (address.searchParams.get("year") !== thisYear) return route.continue();
      address.searchParams.set("year", raceYear);
      const answer = await route.fetch({ url: address.href });
      const cards = (await answer.json()) as { review_due: boolean }[];
      return route.fulfill({
        response: answer,
        json: cards.map((card) => ({ ...card, review_due: true })),
      });
    });
    await page.goto(home);
    const card = section(page, `Como foi ${CHOSEN}?`);
    await press(card, "Dizer se voltavas");
    await card.getByText("Mais pormenores, se quiseres").click();
    await review(page, "atleta-opiniao");
    await page.unrouteAll();
  });

  await visit(`${home}/membros`, "atleta-equipa", "Sair da equipa");
  await visit(`${home}/liga`, "atleta-liga", "Entrar na liga");
  await visit("/cofre/registo", "atleta-acessos", "Ainda ninguém pediu nem abriu os teus dados.");
  await visit("/cofre/seguranca", "atleta-seguranca", "Ainda não tens um cofre neste dispositivo");
  await visit("/perfil", "perfil", "Nomes nos resultados");
  await visit("/perfil/visibilidade", "perfil-visibilidade", "O meu e-mail");
  await visit("/perfil/palavra-passe", "perfil-palavra-passe", "Palavra-passe da conta");
  await visit("/perfil/segundo-fator", "perfil-segundo-fator", "Ligar o segundo fator");
  await visit("/perfil/dispositivos", "perfil-dispositivos", "Este dispositivo");
  await page.goto(`${home}/gerir/provas`);
  await expect(page.getByText("Página não encontrada").first()).toBeVisible();
});
