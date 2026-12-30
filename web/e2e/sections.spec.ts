/** Sections, the owner, and the name and photo that a member shows, with a real picture. */

import { deflateSync, crc32 } from "node:zlib";

import type { Browser, Locator, Page } from "@playwright/test";

import { expect, expectAccessible, test } from "./fixtures.ts";
import {
  choose,
  createTeam,
  createVault,
  invite,
  join,
  PASSWORD,
  person,
  press,
  section,
  signUp,
} from "./people.ts";

const TRAIL = "Trail da Serra Alta";
const PROFILE = "O meu nome e fotografia";

/** Write a PNG with a text inside, as a camera leaves its name and the place. */
function picture(width: number, height: number, secret: string): Buffer {
  const chunk = (name: string, content: Buffer) => {
    const body = Buffer.concat([Buffer.from(name, "latin1"), content]);
    const frame = Buffer.alloc(8);
    frame.writeUInt32BE(content.length, 0);
    frame.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([frame.subarray(0, 4), body, frame.subarray(4)]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height, 120);
  for (let row = 0; row < height; row += 1) {
    rows[row * (width * 3 + 1)] = 0;
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("tEXt", Buffer.from(`Comment\0${secret}`, "latin1")),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Return the width of the first photo in a list once it is drawn. */
const drawn = (list: Locator) =>
  list
    .locator("img")
    .first()
    .evaluate((image) => (image as HTMLImageElement).naturalWidth);

/** Open the team page of an owner and of an athlete. */
async function team(browser: Browser, tag: string): Promise<[Page, Page, string]> {
  const owner = await person(browser);
  const athlete = await person(browser);
  await signUp(owner, `dona-${tag}@example.org`, "Ana");
  await createVault(owner);
  const home = await createTeam(owner, `Secções ${tag}`);
  await invite(owner, home, `rui-${tag}@example.org`);
  await join(athlete, `rui-${tag}@example.org`, "Rui");
  return [owner, athlete, home];
}

test("a section has its own admin, and a member shows a photo and takes it back", async ({
  browser,
}, { project }) => {
  const [owner, athlete, home] = await team(browser, `${project.name}-${Date.now()}`);

  await test.step("the owner makes a section and gives it to an athlete", async () => {
    await owner.goto(`${home}/gerir/seccoes`);
    await press(owner, "Criar secção");
    const form = section(owner, "Secção nova");
    await form.getByLabel("Nome da secção").fill("Serra");
    await press(form, "Criar secção");
    await expect(owner.getByRole("heading", { level: 1, name: "Serra" })).toBeVisible();
    const box = section(owner, "Administração");
    await press(box, "Acrescentar administrador");
    await box.getByLabel("Pessoa").selectOption({ label: "Rui" });
    await press(box, "Dar administração");
    await expect(box.getByRole("button", { name: "Passar a atleta na secção: Rui" })).toBeVisible();
    await expectAccessible(owner, "sections");
  });

  await test.step("the admin of the section chooses a race for it, and runs its pages", async () => {
    await choose(athlete, home, TRAIL);
    await athlete.getByRole("link", { name: "Gerir inscrições" }).click();
    await expect(athlete.getByText("Ainda ninguém se inscreveu")).toBeVisible();
    await athlete.goto(home);
    await athlete.getByLabel("Secção").selectOption({ label: "Serra" });
    await expect(athlete.getByRole("link", { name: TRAIL })).toBeVisible();
    await athlete.goto(`${home}/gerir/historico`);
    await expect(athlete.getByText("Página não encontrada").first()).toBeVisible();
  });

  await test.step("the browser makes the photo small and leaves its metadata behind", async () => {
    await athlete.goto("/perfil/visibilidade");
    const box = section(athlete, PROFILE);
    await box.getByLabel("Nome", { exact: true }).fill("Rui Fictício");
    await box.getByLabel("Fotografia (opcional)").setInputFiles({
      name: "praia.png",
      mimeType: "image/png",
      buffer: picture(1200, 900, "camera-e-local"),
    });
    await box.getByLabel("Li e aceito", { exact: true }).check();
    await press(box, "Mostrar à equipa");
    await expect(box.getByText("Rui Fictício")).toBeVisible();
    await expect.poll(() => drawn(box)).toBe(512);
    await expectAccessible(athlete, "profile");
    const source = await box.locator("img").first().getAttribute("src");
    const answer = await athlete.request.get(source ?? "");
    expect(answer.headers()["content-type"]).toBe("image/webp");
    expect((await answer.body()).toString("latin1")).not.toContain("camera-e-local");
  });

  await test.step("the team sees it until the member takes it back", async () => {
    await owner.goto(`${home}/gerir/pessoas`);
    const list = section(owner, "Pessoas");
    await expect(list.getByText("Rui Fictício")).toBeVisible();
    await expect.poll(() => drawn(list)).toBe(512);
    await press(section(athlete, PROFILE), "Deixar de mostrar");
    await expect(section(athlete, PROFILE).getByText("Rui Fictício")).toBeHidden();
    await owner.reload();
    await expect(list.getByText("Rui", { exact: true })).toBeVisible();
    await expect(list.locator("img")).toHaveCount(0);
  });

  await test.step("the owner passes the team on, and the new owner deletes it", async () => {
    await press(owner, "Dar administração: Rui");
    await press(owner, "Passar a equipa a Rui");
    await expect(owner.getByRole("button", { name: "Passar a equipa a Rui" })).toBeHidden();
    await owner.getByRole("link", { name: "Definições" }).click();
    await expect(section(owner, "Nome e base")).toBeVisible();
    await expect(section(owner, "Apagar a equipa")).toBeHidden();
    await athlete.goto(`${home}/gerir/definicoes`);
    const box = section(athlete, "Apagar a equipa");
    await box.getByLabel("A tua palavra-passe").fill(PASSWORD);
    await press(box, "Apagar a equipa");
    await expect(athlete.getByLabel("Nome da equipa")).toBeVisible();
    await owner.goto(home);
    await expect(owner.getByText("Página não encontrada").first()).toBeVisible();
  });
});
