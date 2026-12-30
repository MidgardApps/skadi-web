/** The pages of an admin: accessibility, width, and errors of the browser, on four screens and in both themes. */

import writeExcel from "write-excel-file/universal";

import { expect, test } from "./fixtures.ts";
import {
  choose,
  createTeam,
  createVault,
  fillVault,
  person,
  press,
  section,
  signUp,
  unlock,
} from "./people.ts";
import { review } from "./review.ts";

/** A small PDF with two columns: a year and a race. */
function racePdf(): Buffer {
  const text = "BT /F1 12 Tf 50 700 Td (2023) Tj 120 0 Td (Corrida do PDF) Tj ET";
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${text.length}>>stream\n${text}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let body = "%PDF-1.4\n";
  const places = objects.map((object, index) => {
    const at = body.length;
    body += `${index + 1} 0 obj${object}endobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  return Buffer.from(
    `${body}xref\n0 6\n0000000000 65535 f \n${places.join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${body.length}\n%%EOF`,
    "latin1",
  );
}

test("every page fits, is accessible, and breaks no rule of the browser", async ({ browser }) => {
  test.setTimeout(600_000);
  const page = await person(browser);
  const visit = async (path: string, name: string, ready: string | RegExp) => {
    await page.goto(path);
    await expect(page.getByText(ready).first()).toBeVisible();
    await review(page, name);
  };

  await visit("/entrar", "entrar", "Ainda não tens conta?");
  await visit("/criar-conta", "criar-conta", "Já tenho conta");
  await visit("/recuperar", "recuperar", "Enviar ligação");
  await signUp(page, `paginas-${Date.now()}@example.org`, "Ana");
  await visit("/", "inicio", "Criar equipa");
  await visit("/cofre", "cofre-novo", "Criar o cofre");
  await createVault(page);
  await fillVault(page);
  await review(page, "cofre");
  const home = await createTeam(page, "Trilhos da Serra");
  await review(page, "gerir-definicoes");
  await page.goto(`${home}/gerir/seccoes`);
  await press(page, "Criar secção");
  await page.getByLabel("Nome da secção").fill("Serra");
  await press(section(page, "Secção nova"), "Criar secção");
  await press(section(page, "Administração"), "Acrescentar administrador");
  await review(page, "gerir-seccao");

  await test.step("a PDF is read on the device", async () => {
    await page.goto(`${home}/gerir/historico`);
    await page
      .getByLabel("Ficheiro")
      .setInputFiles({ name: "lista.pdf", mimeType: "application/pdf", buffer: racePdf() });
    await press(page, "Ler tabela");
    await expect(page.getByRole("textbox", { name: /Prova/ }).first()).toHaveValue(
      "Corrida do PDF",
    );
  });

  await test.step("a spreadsheet is read on the device", async () => {
    await page.goto(`${home}/gerir/historico`);
    const blob = await writeExcel(
      [
        ["Ano", "Prova", "Atletas", "Avaliação"],
        [2025, "Trail da Serra Alta", 8, 5],
        [2024, "Corrida do Rio", 4, 3],
      ].map((row) => row.map((value) => ({ value }))),
    ).toBlob();
    const buffer = Buffer.from(await blob.arrayBuffer());
    await page.getByLabel("Ficheiro").setInputFiles({
      name: "historico.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer,
    });
    await press(page, "Ler tabela");
    await expect(page.getByRole("textbox", { name: /Prova/ }).first()).toHaveValue(
      "Trail da Serra Alta",
    );
    await review(page, "gerir-historico-tabela");
    await press(page, /^Importar/);
    await expect(page.locator("#content").getByText("Importação concluída.")).toBeVisible();
    await review(page, "gerir-historico");
  });

  const race = await choose(page, home, "Trail da Serra Alta");
  await expect(page.locator(".leaflet-container")).toHaveCount(0);
  await press(page, "Mostrar mapa");
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await review(page, "prova-escolhida");
  await press(section(page, "Inscrição"), "Quero ir");
  await expect(section(page, "A tua inscrição")).toBeVisible();
  await press(section(page, "A tua inscrição"), "Partilhar dados");
  await unlock(page);
  await press(section(page, "A tua inscrição"), "Partilhar");
  await expect(
    page.locator("#content").getByText(/A equipa já pode abrir os teus dados/),
  ).toBeVisible();
  await review(page, "prova-inscrita");
  await page.getByRole("link", { name: "Gerir inscrições" }).click();
  await press(page, "Abrir dados");
  await expect(page.getByRole("region", { name: "Tabela de dados" })).toBeVisible();
  await page.getByLabel("Escolher todos").check();
  await review(page, "inscricoes");
  await press(page, /^Aprovar \(1\)/);
  await expect(page.getByText("Aprovado", { exact: true }).first()).toBeVisible();

  // The race of the calendar is in 60 days.
  const raceYear = new Date(Date.now() + 60 * 86_400_000).getFullYear();
  await visit(home, "epoca", "Trail da Serra Alta");
  await visit(`${home}/gerir/provas`, "gerir-provas", /\d+ provas/);
  await visit(`${home}/gerir/provas?tipo=trail&perto=60`, "gerir-provas-filtros", "Limpar tudo");
  await visit(`${home}/gerir/provas/proxima-epoca`, "gerir-opinioes", /Sem provas feitas/);
  await visit(`${home}/gerir/criterios`, "gerir-criterios", "Guardar critérios");
  await visit(`${home}/gerir/seccoes`, "gerir-seccoes", "Serra");
  await visit(`${home}/gerir/pessoas`, "gerir-pessoas", "Dono da equipa");
  await visit(`${home}/gerir/convites`, "gerir-convites", "Convidar para a equipa");
  await visit(`${home}/gerir/orcamento?ano=${raceYear}`, "gerir-orcamento", "Trail da Serra Alta");
  await visit(`${home}/estatisticas`, "estatisticas", "Estatísticas");
  await visit(`${home}/circuitos`, "circuitos", "Ainda não há circuitos");
  await visit(`${home}/gerir/reembolsos`, "gerir-reembolsos", "Sem pedidos de reembolso");
  await visit(`${home}/liga`, "liga", "Entrar na liga");
  await visit(`${home}/provas/nova`, "prova-nova", "Nome");
  await visit("/cofre/partilhas", "partilhas", "Partilhado agora");
  await page.goto("/cofre/registo");
  await unlock(page);
  await expect(page.locator("#content").getByText("O registo está completo")).toBeVisible();
  await review(page, "registo");
  await visit("/avisos", "avisos", "Avisos");
  await page.goto("/cofre/seguranca");
  await unlock(page);
  await expect(section(page, "A tua impressão")).toBeVisible();
  await review(page, "cofre-seguranca");
  await visit("/nao-existe", "nao-existe", "Página não encontrada");
  expect(race).toContain("/provas/");
});
