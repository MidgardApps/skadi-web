import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { fireEvent, screen } from "@testing-library/react";

import { toBase64 } from "../../crypto/bytes.ts";
import { fill, open, press, Reply, section, see, settle, type Routes } from "../../test/app.tsx";
import { fakeCanvas, PICTURE } from "../../test/canvas.ts";
import { address, consent, ids, inDays, me, team, teamPath } from "../../test/data.ts";

const T = `/teams/${ids.team}`;
const PAGE = "/perfil/visibilidade";
const TITLE = "O meu nome e fotografia";
const own = { user_id: ids.ana, name: "Ana Fictícia", has_photo: true, consented_at: inDays(-1) };
const members = [
  { user_id: ids.ana, alias: "Ana", role: "admin", owner: true },
  { user_id: ids.rui, alias: "Rui", role: "admin", owner: false },
  { user_id: ids.third, alias: "Eva", role: "athlete", owner: false },
].map((row) => ({ ...row, joined_at: inDays(-3), email: null }));
const routes = (change: Routes = {}): Routes => ({
  [`GET ${T}`]: { ...team, role: "athlete" },
  [`GET ${T}/members`]: members,
  [`PUT ${T}/profiles/me`]: undefined,
  [`DELETE ${T}/profiles/me`]: undefined,
  ...change,
});

let restore = () => undefined as void;
afterEach(() => {
  restore();
  restore = () => undefined;
});

test("nothing is shown before the member read the text and accepted it", async () => {
  restore = fakeCanvas().restore;
  const app = await open(PAGE, routes());
  const box = section(TITLE);
  await see("A equipa vê o teu nome e a tua fotografia.");
  assert.equal(document.querySelector("img"), null);
  const accept = screen.getByLabelText<HTMLInputElement>("Li e aceito");
  assert.deepEqual([accept.checked, accept.required], [false, true]);
  assert.equal(screen.queryByText("Deixar de mostrar"), null);
  fill({ Nome: "Ana Fictícia", "Fotografia (opcional)": new File(["x"], "praia.heic") }, box);
  fill({ "Li e aceito": true }, box);
  fireEvent.submit(box.querySelector("form")!);
  await settle();
  // The photo is the one that the canvas wrote, and not the file.
  assert.deepEqual(app.sent(`PUT ${T}/profiles/me`), [
    { name: "Ana Fictícia", consent_version: 1, photo: toBase64(PICTURE) },
  ]);
});

test("a member sees what is shown, changes it, and takes it back", async () => {
  const app = await open(PAGE, routes({ [`GET ${T}/profiles`]: [own] }));
  const source = `/api/v1${T}/profiles/${ids.ana}/photo?v=${encodeURIComponent(own.consented_at)}`;
  const pictures = () =>
    [...document.querySelectorAll("img")].map((item) => item.getAttribute("src"));
  assert.deepEqual(pictures(), [source]);
  await app.go(`${teamPath}/membros`);
  assert.deepEqual(pictures(), [source]);
  await press("O que a equipa vê de mim");
  assert.equal(app.place(), `${PAGE}?equipa=${ids.team}`);
  const box = section(TITLE);
  fill({ Nome: "Ana Inventada", "Li e aceito": true }, box);
  await press("Guardar", box);
  fill({ "Retirar a fotografia": true }, box);
  await press("Guardar", box);
  assert.deepEqual(app.sent(`PUT ${T}/profiles/me`), [
    // Without a choice, the server keeps the photo.
    { name: "Ana Inventada", consent_version: 1 },
    { name: "Ana Inventada", consent_version: 1, photo: null },
  ]);
  await press("Deixar de mostrar");
  assert.equal(app.sent(`DELETE ${T}/profiles/me`).length, 1);
});

test("a picture that the browser cannot read is not sent", async () => {
  restore = fakeCanvas({ broken: true }).restore;
  const app = await open(PAGE, routes());
  const box = section(TITLE);
  fill({ Nome: "Ana", "Fotografia (opcional)": new File(["x"], "x.txt") }, box);
  fill({ "Li e aceito": true }, box);
  await press("Mostrar à equipa", box);
  await see(/Não foi possível ler esta imagem/);
  assert.deepEqual(app.sent(`PUT ${T}/profiles/me`), []);
});

test("the address starts hidden, and a member shows and hides it", async () => {
  const where = `${T}/profiles/me/address`;
  let shown = false;
  const app = await open(
    PAGE,
    routes({
      [`GET ${where}`]: () => ({ ...address, shown }),
      [`PUT ${where}`]: () => {
        shown = true;
      },
      [`DELETE ${where}`]: () => {
        shown = false;
      },
    }),
  );
  const box = section("O meu e-mail");
  await see("Só os administradores veem o teu e-mail.");
  assert.equal(
    screen.getByLabelText<HTMLInputElement>("Li e aceito mostrar o e-mail").required,
    true,
  );
  fill({ "Li e aceito mostrar o e-mail": true }, box);
  fireEvent.submit(box.querySelector("form")!);
  await see("Os administradores veem o teu e-mail.");
  assert.deepEqual(app.sent(`PUT ${where}`), [{ consent_version: 1 }]);
  await press("Esconder o e-mail", box);
  await see("Só os administradores veem o teu e-mail.");
  assert.equal(app.sent(`DELETE ${where}`).length, 1);
});

const PEOPLE = `${teamPath}/gerir/pessoas`;
const asAdmin = (owner: boolean, change: Routes = {}) =>
  routes({
    "GET /auth/me": me("admin"),
    [`GET ${T}`]: { ...team, owner },
    [`GET ${T}/invitations`]: [],
    [`GET ${T}/key`]: { version: 0, public_key: null, usable: false, own_wrap: null, admins: [] },
    ...change,
  });

test("only the owner decides about another admin, passes the team on, and deletes it", async () => {
  await open(PEOPLE, asAdmin(false));
  assert.equal(screen.queryByRole("button", { name: "Remover Rui" }), null);
  assert.ok(screen.getByRole("button", { name: "Remover Eva" }));
  assert.equal(screen.queryByLabelText("A tua palavra-passe"), null);

  const app = await open(
    PEOPLE,
    asAdmin(true, {
      [`PUT ${T}/owner`]: new Reply(422, "not_an_admin", "Tem de ser administrador."),
      [`PUT ${T}/members/${ids.rui}`]: undefined,
      [`POST ${T}/delete`]: undefined,
    }),
  );
  await see("Dono da equipa");
  await press("Passar a equipa a Rui");
  await see("Tem de ser administrador.");
  assert.deepEqual(app.sent(`PUT ${T}/owner`), [{ user_id: ids.rui }]);
  assert.equal(screen.queryByRole("button", { name: "Passar a equipa a Eva" }), null);
  await press("Passar a atleta: Rui");
  assert.deepEqual(app.sent(`PUT ${T}/members/${ids.rui}`), [{ role: "athlete" }]);

  await press("Definições");
  const box = section("Apagar a equipa");
  const said = window.confirm;
  fill({ "A tua palavra-passe": " frase com espaços " }, box);
  window.confirm = () => false;
  await press("Apagar a equipa", box);
  window.confirm = said;
  assert.deepEqual(app.sent(`POST ${T}/delete`), []);
  app.server.table["GET /auth/me"] = { ...me(), teams: [] };
  await press("Apagar a equipa", box);
  assert.deepEqual(app.sent(`POST ${T}/delete`), [{ password: " frase com espaços " }]);
  assert.equal(app.place(), "/");
});

test("somebody in two teams chooses for which one, and somebody in none reads why it is empty", async () => {
  const account = me();
  account.teams.push({ id: ids.other, name: "Raposas", role: "athlete" });
  const other = `/teams/${ids.other}/profiles`;
  const app = await open(
    PAGE,
    routes({
      "GET /auth/me": account,
      [`GET ${T}/profiles`]: [own],
      [`GET ${other}`]: [],
      [`GET ${other}/consent`]: consent,
      [`GET ${other}/me/address`]: address,
    }),
  );
  assert.ok(screen.getByText("Deixar de mostrar"));
  await press("Raposas");
  assert.equal(app.place(), `${PAGE}?equipa=${ids.other}`);
  assert.equal(screen.queryByText("Deixar de mostrar"), null);
  await open(PAGE, { "GET /auth/me": { ...me(), teams: [] } });
  await see("Ainda não estás em nenhuma equipa");
});
