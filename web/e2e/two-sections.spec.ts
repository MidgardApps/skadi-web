/** One race for two sections, and an admin of a section who opens data with the key of the section. */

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

const TRAIL = "Trail da Serra Alta";

/** Create a section and give it an admin. Return the address of its page. */
async function createSection(owner: Page, home: string, name: string, admin: string) {
  await owner.goto(`${home}/gerir/seccoes`);
  await press(owner, "Criar secção");
  const form = section(owner, "Secção nova");
  await form.getByLabel("Nome da secção").fill(name);
  await press(form, "Criar secção");
  await expect(owner.getByRole("heading", { level: 1, name })).toBeVisible();
  const box = section(owner, "Administração");
  await press(box, "Acrescentar administrador");
  await box.getByLabel("Pessoa").selectOption({ label: admin });
  await press(box, "Dar administração");
  await expect(
    box.getByRole("button", { name: `Passar a atleta na secção: ${admin}` }),
  ).toBeVisible();
  return new URL(owner.url()).pathname;
}

test("two sections go to the same race, and each one has its own enrollments", async ({ browser }, {
  project,
}) => {
  const tag = `${project.name}-${Date.now()}`;
  const owner = await person(browser);
  const leader = await person(browser);
  const other = await person(browser);
  const athlete = await person(browser);
  await signUp(owner, `dona2-${tag}@example.org`, "Ana");
  await createVault(owner);
  const home = await createTeam(owner, `Duas secções ${project.name}`);
  for (const [page, name] of [
    [leader, "Rui"],
    [other, "Eva"],
    [athlete, "Zé"],
  ] as const) {
    const email = `${name === "Zé" ? "ze" : name.toLowerCase()}2-${tag}@example.org`;
    await invite(owner, home, email);
    await join(page, email, name);
  }
  const trail = await createSection(owner, home, "Serra", "Rui");
  await createSection(owner, home, "Estrada", "Eva");

  const race = await choose(leader, home, TRAIL);

  await test.step("the second section chooses the race with terms of its own", async () => {
    await other.goto(race);
    await press(other, "Escolher também para Estrada");
    await press(section(other, "Escolher também para outra secção"), "Juntar à época");
    const choice = other.getByRole("group", { name: "Secção desta prova" });
    await expect(choice.getByRole("button", { name: "Estrada" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expectAccessible(other, "race of two sections");
  });

  await test.step("without a key of its own the section reads why it opens nothing", async () => {
    await leader.goto(`${race}/inscricoes`);
    await expect(leader.getByText("Ainda ninguém se inscreveu")).toBeVisible();
    await createVault(leader);
    await leader.goto(trail);
    const key = section(leader, "Chave da secção");
    await unlock(leader);
    await press(key, "Criar chave da secção");
    await expect(key.getByText("Pode abrir dados").first()).toBeVisible();
    await expect(key.getByRole("button", { name: "Voltar à chave da equipa" })).toBeHidden();
    await expectAccessible(leader, "key of a section");
  });

  await test.step("the athlete sees who opens the data, and goes with one section", async () => {
    await createVault(athlete);
    await fillVault(athlete);
    await athlete.goto(`${home}/membros`);
    await press(athlete, "Entrar na secção Serra");
    await expect(athlete.getByRole("button", { name: "Sair da secção Serra" })).toBeVisible();
    // The place of the own section comes first.
    await athlete.goto(race);
    const choice = athlete.getByRole("group", { name: "Secção desta prova" });
    await expect(choice.getByRole("button", { name: "Serra" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const signup = section(athlete, "Inscrição");
    await press(signup, "Quero ir");
    const mine = section(athlete, "A tua inscrição");
    await press(mine, "Partilhar dados");
    await unlock(athlete);
    await expect(mine.getByText(/Impressão da chave da secção/)).toBeVisible();
    await expect(mine.getByText(/Quem pode abrir:.*Rui/)).toBeVisible();
    await expectAccessible(athlete, "share with a section");
    await press(mine, "Partilhar");
    await expect(mine.getByText(/já pode abrir os teus dados/)).toBeVisible();
  });

  await test.step("only the admin of that section opens them", async () => {
    await leader.goto(`${race}/inscricoes`);
    const shared = section(leader, "Dados partilhados");
    await unlock(leader);
    await press(shared, "Abrir dados");
    await expect(shared.getByRole("cell", { name: MARKED.name })).toBeVisible();
    await other.goto(`${race}/inscricoes`);
    await press(other.getByRole("group", { name: "Secção desta prova" }), "Estrada");
    await expect(other.getByText("Ainda ninguém se inscreveu")).toBeVisible();
    await expect(section(other, "Dados partilhados")).toBeHidden();
  });
});
