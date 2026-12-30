import assert from "node:assert/strict";
import test from "node:test";
import { screen } from "@testing-library/react";

import { control, fill, open, press, Reply, section, see, until } from "../../test/app.tsx";
import { ids, me, team, teamPath } from "../../test/data.ts";

const signedOut = new Reply(401, "unauthenticated");
const password = "três palavras soltas";
const on = { on: true, recovery_codes_left: 10 };
const setup = {
  key: "ABCD EFGH IJKL MNOP",
  address: "otpauth://totp/Skadi:ana%40example.org?secret=ABCDEFGHIJKLMNOP&issuer=Skadi",
};
const wrong = new Reply(403, "wrong_code", "O código não está certo.");
const FACTOR = "Segundo fator";

/** Open the sign-in page of an account with a second factor, and give the right password. */
async function halfWay(answer: (body: unknown) => unknown) {
  let account: unknown = signedOut;
  const app = await open("/entrar?from=%2Fconta", {
    "GET /auth/me": () => account,
    "POST /auth/login": { tokens: null, challenge: "half" },
    "POST /auth/login/code": ({ body }: { body: unknown }) => {
      const said = answer(body);
      account = said instanceof Reply ? account : me();
      return said;
    },
  });
  fill({ "E-mail": "ana@example.org", "Palavra-passe": password });
  await press("Entrar");
  await see(/a aplicação do teu telemóvel mostra agora/);
  return app;
}

test("a sign-in with a second factor asks for the code, and keeps the challenge out of the address", async () => {
  const app = await halfWay((body) =>
    (body as { code: string }).code === "000000" ? wrong : { tokens: null, challenge: null },
  );
  assert.equal(app.place(), "/entrar?from=%2Fconta");
  const field = control("Código da aplicação");
  assert.equal(document.activeElement, field);
  assert.equal(field.autocomplete, "one-time-code");
  fill({ "Código da aplicação": "000000" });
  await press("Entrar");
  await see("O código não está certo.");
  fill({ "Código da aplicação": "123 456" });
  await press("Entrar");
  await until(() => assert.equal(app.place(), "/perfil"));
  assert.deepEqual(app.sent("POST /auth/login/code"), [
    { challenge: "half", code: "000000" },
    { challenge: "half", code: "123 456" },
  ]);
});

test("somebody without the phone uses a recovery code, or starts again", async () => {
  const app = await halfWay(() => new Reply(401, "challenge_over", "Passou demasiado tempo."));
  await press("Usar um código de recuperação");
  assert.equal(document.activeElement, control("Código de recuperação"));
  await press("Usar o código da aplicação");
  await press("Usar um código de recuperação");
  fill({ "Código de recuperação": "ABCD-EFGH-IJKL-MNOP" });
  await press("Entrar");
  await see("Passou demasiado tempo.");
  assert.deepEqual(app.sent("POST /auth/login/code"), [
    { challenge: "half", code: "ABCD-EFGH-IJKL-MNOP" },
  ]);
  await press("Voltar atrás");
  await see("Ainda não tens conta?");
});

test("turning the second factor on shows the picture, the key, and the recovery codes once", async (t) => {
  const copied: string[] = [];
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text: string) => void copied.push(text) },
  });
  const saved: Blob[] = [];
  t.mock.method(URL, "createObjectURL", (file: Blob) => {
    saved.push(file);
    return "blob:codes";
  });
  t.mock.method(window.HTMLAnchorElement.prototype, "click", () => undefined);
  let state = { on: false, recovery_codes_left: 0 };
  const app = await open("/perfil/segundo-fator", {
    "GET /auth/factor": () => state,
    "POST /auth/factor/setup": setup,
    "POST /auth/factor/confirm": () => {
      state = on;
      return { codes: ["AAAA-BBBB", "CCCC-DDDD"] };
    },
  });
  const box = section(FACTOR);
  fill({ "A tua palavra-passe": password }, box);
  await press("Ligar o segundo fator", box);
  await until(() => screen.getByRole("img", { name: "Imagem para a aplicação de códigos" }));
  await see(setup.key);
  await see("ana@example.org");
  await see("6 algarismos, a cada 30 segundos");
  await press("Copiar a chave", box);
  await see(/A chave está copiada/);
  assert.deepEqual(copied.splice(0), ["ABCDEFGHIJKLMNOP"]);
  assert.equal(
    screen.getByRole("link", { name: "Abrir na aplicação" }).getAttribute("href"),
    setup.address,
  );
  await press("Cancelar", box);
  fill({ "A tua palavra-passe": password }, box);
  await press("Ligar o segundo fator", box);
  fill({ "Código da aplicação": "123456" }, box);
  await press("Confirmar", box);
  await see("AAAA-BBBB");
  await press("Copiar", box);
  await see("Os códigos estão copiados.");
  await press("Guardar num ficheiro", box);
  assert.deepEqual(copied, ["AAAA-BBBB\nCCCC-DDDD\n"]);
  assert.equal(await saved[0]?.text(), "AAAA-BBBB\nCCCC-DDDD\n");
  await press("Já os guardei", box);
  await see("Restam 10 códigos de recuperação.");
  assert.equal(screen.queryByText("AAAA-BBBB"), null);
  assert.deepEqual(app.sent("POST /auth/factor/setup"), [{ password }, { password }]);
  assert.deepEqual(app.sent("POST /auth/factor/confirm"), [{ code: "123456" }]);
});

test("a browser that refuses to copy says so", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: () => Promise.reject(new Error("denied")) },
  });
  await open("/perfil/segundo-fator", {
    "GET /auth/factor": { on: false, recovery_codes_left: 0 },
    "POST /auth/factor/setup": setup,
    "POST /auth/factor/confirm": { codes: ["AAAA-BBBB"] },
  });
  const box = section(FACTOR);
  fill({ "A tua palavra-passe": password }, box);
  await press("Ligar o segundo fator", box);
  await press("Copiar a chave", box);
  await see(/O navegador não deixou copiar/);
  fill({ "Código da aplicação": "123456" }, box);
  await press("Confirmar", box);
  await press("Copiar", box);
  await see(/O navegador não deixou copiar/);
  assert.equal(screen.queryByText("Os códigos estão copiados."), null);
});

test("new recovery codes, and turning the second factor off", async () => {
  let state = { on: true, recovery_codes_left: 1 };
  const app = await open("/perfil/segundo-fator", {
    "GET /auth/factor": () => state,
    "POST /auth/factor/recovery-codes": () => {
      state = on;
      return { codes: ["EEEE-FFFF"] };
    },
    "POST /auth/factor/off": () => {
      state = { on: false, recovery_codes_left: 0 };
    },
  });
  await see("Resta 1 código de recuperação.");
  await see("Pede códigos novos antes de ficares sem nenhum.");
  const box = section(FACTOR);
  const proof = { "A tua palavra-passe": password, "Código da aplicação": "123456" };
  await press("Códigos de recuperação novos", box);
  await press("Cancelar", box);
  await press("Códigos de recuperação novos", box);
  fill(proof, box);
  await press("Criar códigos novos", box);
  await see("EEEE-FFFF");
  await press("Já os guardei", box);
  assert.equal(screen.queryByText("Pede códigos novos antes de ficares sem nenhum."), null);
  await press("Desligar o segundo fator", box);
  fill(proof, box);
  await press("Desligar", box);
  await see(/Precisas de uma aplicação de códigos/);
  const sent = [{ password, code: "123456" }];
  assert.deepEqual(app.sent("POST /auth/factor/recovery-codes"), sent);
  assert.deepEqual(app.sent("POST /auth/factor/off"), sent);
});

test("deleting the account or the team asks for the code when the second factor is on", async () => {
  let account: unknown = me();
  let app = await open("/perfil", {
    "GET /auth/me": () => account,
    "GET /auth/factor": on,
    "POST /auth/me/delete": () => {
      account = signedOut;
    },
  });
  await press("Apagar a conta");
  const proof = { "A tua palavra-passe": password, "Código da aplicação": "123456" };
  fill(proof, section("Apagar a conta"));
  await press("Apagar para sempre");
  await until(() => assert.ok(app.place().startsWith("/entrar")));
  assert.deepEqual(app.sent("POST /auth/me/delete"), [{ password, code: "123456" }]);

  window.confirm = () => true;
  app = await open(`${teamPath}/gerir/definicoes`, {
    "GET /auth/me": me("admin"),
    "GET /auth/factor": on,
    [`GET /teams/${ids.team}`]: { ...team, owner: true },
    [`GET /teams/${ids.team}/members`]: [],
    [`GET /teams/${ids.team}/invitations`]: [],
    [`POST /teams/${ids.team}/delete`]: undefined,
  });
  fill(proof, section("Apagar a equipa"));
  await press("Apagar a equipa", section("Apagar a equipa"));
  assert.deepEqual(app.sent(`POST /teams/${ids.team}/delete`), [{ password, code: "123456" }]);
});

test("an owner with a second factor proves it before giving the team away", async () => {
  const app = await open(`${teamPath}/gerir/pessoas`, {
    "GET /auth/me": me("admin"),
    "GET /auth/factor": on,
    [`GET /teams/${ids.team}`]: { ...team, owner: true },
    [`GET /teams/${ids.team}/members`]: [
      { user_id: ids.rui, alias: "Rui", role: "admin", owner: false, email: null },
    ],
    [`GET /teams/${ids.team}/invitations`]: [],
    [`PUT /teams/${ids.team}/owner`]: undefined,
  });
  const people = section("Pessoas");
  await press("Passar a equipa a Rui", people);
  assert.deepEqual(app.sent(`PUT /teams/${ids.team}/owner`), []);
  await press("Cancelar", people);
  await press("Passar a equipa a Rui", people);
  fill({ "A tua palavra-passe": password, "Código da aplicação": "123456" }, people);
  await press("Passar a equipa a Rui", people);
  assert.deepEqual(app.sent(`PUT /teams/${ids.team}/owner`), [
    { user_id: ids.rui, password, code: "123456" },
  ]);
});

test("an admin without a second factor reads what is missing", async () => {
  const locked = { ...team, role: "athlete", second_factor_needed: true };
  const routes = { [`GET /teams/${ids.team}`]: locked, [`GET /teams/${ids.team}/members`]: [] };
  for (const page of ["pontuacao", "orcamento"]) {
    await open(`${teamPath}/${page}`, routes);
    await see("Falta o segundo fator");
  }
  await open(`${teamPath}/membros`, routes);
  await see("Para administrares esta equipa ou uma secção dela, liga o segundo fator.");
  assert.equal(screen.queryByRole("region", { name: "Convites" }), null);
  await open(`${teamPath}/gerir/criterios`);
  await see("Página não encontrada");
});
