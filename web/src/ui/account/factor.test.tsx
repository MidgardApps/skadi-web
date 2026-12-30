import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { screen } from "@testing-library/react";

import { control, fill, open, press, Reply, section, see, until } from "../../test/app.tsx";
import { ids, me, team, teamPath } from "../../test/data.ts";

const signedOut = new Reply(401, "unauthenticated");
const password = "três palavras soltas";
const off = { on: false, recovery_codes_left: 0, app: false, passkeys: [] };
const on = { on: true, recovery_codes_left: 10, app: true, passkeys: [] };
const phone = {
  id: ids.other,
  name: "Telemóvel",
  created_at: "2026-12-01T10:00:00Z",
  last_used_at: "2026-12-20T10:00:00Z",
};
const withPasskey = { ...on, app: false, passkeys: [phone] };
const setup = {
  key: "ABCD EFGH IJKL MNOP",
  address: "otpauth://totp/Skadi:ana%40example.org?secret=ABCDEFGHIJKLMNOP&issuer=Skadi",
};
const wrong = new Reply(403, "wrong_code", "O código não está certo.");
const FACTOR = "Segundo fator";

afterEach(() => Reflect.deleteProperty(window, "PublicKeyCredential"));

const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const options = { challenge: "AQID", rp_id: "skadi.example", credential_ids: ["BAUG"] };
const signed = {
  credential_id: "BAUG",
  client_data: "Bw",
  authenticator_data: "CA",
  signature: "CQ",
};

/** Give jsdom a device with a passkey, and keep what the page asked of it. */
function device(fails?: () => unknown) {
  const asked: { create: CredentialCreationOptions[]; get: CredentialRequestOptions[] } = {
    create: [],
    get: [],
  };
  const credentials = {
    create: async (wanted: CredentialCreationOptions) => {
      asked.create.push(wanted);
      return fails
        ? fails()
        : { response: { clientDataJSON: bytes(1), attestationObject: bytes(2) } };
    },
    get: async (wanted: CredentialRequestOptions) => {
      asked.get.push(wanted);
      return fails
        ? fails()
        : {
            rawId: bytes(4, 5, 6),
            response: {
              clientDataJSON: bytes(7),
              authenticatorData: bytes(8),
              signature: bytes(9),
            },
          };
    },
  };
  Object.assign(window, { PublicKeyCredential: class {} });
  Object.defineProperty(navigator, "credentials", { value: credentials, configurable: true });
  return asked;
}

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
  let state = off;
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
  await press("Ligar a aplicação", box);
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
  await press("Ligar a aplicação", box);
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
    "GET /auth/factor": off,
    "POST /auth/factor/setup": setup,
    "POST /auth/factor/confirm": { codes: ["AAAA-BBBB"] },
  });
  const box = section(FACTOR);
  fill({ "A tua palavra-passe": password }, box);
  await press("Ligar a aplicação", box);
  await press("Copiar a chave", box);
  await see(/O navegador não deixou copiar/);
  fill({ "Código da aplicação": "123456" }, box);
  await press("Confirmar", box);
  await press("Copiar", box);
  await see(/O navegador não deixou copiar/);
  assert.equal(screen.queryByText("Os códigos estão copiados."), null);
});

test("new recovery codes, and turning the second factor off", async () => {
  let state = { ...on, recovery_codes_left: 1 };
  const app = await open("/perfil/segundo-fator", {
    "GET /auth/factor": () => state,
    "POST /auth/factor/recovery-codes": () => {
      state = on;
      return { codes: ["EEEE-FFFF"] };
    },
    "POST /auth/factor/off": () => {
      state = off;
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

/** Open the sign-in page of an account that has a passkey, and give the right password. */
async function withKey(methods: string[]) {
  let account: unknown = signedOut;
  const app = await open("/entrar", {
    "GET /auth/me": () => account,
    "POST /auth/login": { tokens: null, challenge: "half", methods },
    "POST /auth/login/passkey/options": options,
    "POST /auth/login/passkey": () => {
      account = me();
      return { tokens: null, challenge: null };
    },
  });
  fill({ "E-mail": "ana@example.org", "Palavra-passe": password });
  await press("Entrar");
  await see(FACTOR);
  return app;
}

test("a sign-in with a passkey signs the challenge of the server", async () => {
  const asked = device();
  const app = await withKey(["code", "passkey"]);
  // Each way leads to the others.
  await press("Usar o código da aplicação");
  await press("Usar um código de recuperação");
  await press("Usar a chave de acesso");
  await press("Usar a chave de acesso");
  await until(() => assert.equal(app.place(), teamPath));
  const [{ publicKey }] = asked.get as [{ publicKey: PublicKeyCredentialRequestOptions }];
  assert.equal(publicKey.rpId, "skadi.example");
  assert.deepEqual(new Uint8Array(publicKey.challenge as ArrayBuffer), new Uint8Array([1, 2, 3]));
  assert.equal(publicKey.allowCredentials?.length, 1);
  assert.deepEqual(app.sent("POST /auth/login/passkey/options"), [{ challenge: "half" }]);
  assert.deepEqual(app.sent("POST /auth/login/passkey"), [{ challenge: "half", passkey: signed }]);
});

test("a dialog that somebody closes says what else works", async () => {
  for (const fails of [
    () => null,
    () => Promise.reject(new DOMException("closed", "NotAllowedError")),
  ]) {
    device(fails);
    const app = await withKey(["passkey"]);
    assert.equal(screen.queryByText("Usar o código da aplicação"), null);
    await press("Usar a chave de acesso");
    await see(/Não deu para usar a chave de acesso/);
    assert.deepEqual(app.sent("POST /auth/login/passkey"), []);
  }
});

test("a browser without passkeys asks an account that has only one for a recovery code", async () => {
  await withKey(["passkey"]);
  assert.ok(control("Código de recuperação"));
  assert.equal(screen.queryByText("Usar a chave de acesso"), null);
});

test("a passkey turns the second factor on, with another user than the one of the vault", async () => {
  const asked = device();
  let state: unknown = off;
  const app = await open("/perfil/segundo-fator", {
    "GET /auth/factor": () => state,
    "POST /auth/factor/passkeys/setup": {
      ...options,
      credential_ids: [],
      user_handle: "CgsM",
      algorithms: [-7, -257],
    },
    "POST /auth/factor/passkeys": () => {
      state = withPasskey;
      return { codes: ["AAAA-BBBB"] };
    },
  });
  const box = section(FACTOR);
  await press("Chave de acesso", box);
  fill({ "Nome desta chave": "Telemóvel", "A tua palavra-passe": password }, box);
  await press("Criar chave de acesso", box);
  await see("AAAA-BBBB");
  await press("Já os guardei", box);
  await see(/Chave de acesso, criada a/);
  // It is the only method, so it goes only with the whole second factor.
  assert.equal(screen.queryByRole("button", { name: "Tirar Telemóvel" }), null);
  const [{ publicKey }] = asked.create as [{ publicKey: PublicKeyCredentialCreationOptions }];
  assert.deepEqual(publicKey.user.id, new Uint8Array([10, 11, 12]));
  assert.equal(publicKey.user.name, "ana@example.org (segundo fator)");
  assert.deepEqual(
    publicKey.pubKeyCredParams.map((item) => item.alg),
    [-7, -257],
  );
  assert.deepEqual(app.sent("POST /auth/factor/passkeys/setup"), [{ password }]);
  assert.deepEqual(app.sent("POST /auth/factor/passkeys"), [
    { name: "Telemóvel", client_data: "AQ", attestation_object: "Ag" },
  ]);
});

test("a device that is registered already says so", async () => {
  device(() => Promise.reject(new DOMException("known", "InvalidStateError")));
  const app = await open("/perfil/segundo-fator", {
    "GET /auth/factor": withPasskey,
    "POST /auth/factor/proof": options,
    "POST /auth/factor/passkeys/setup": { ...options, user_handle: "CgsM", algorithms: [-7] },
  });
  const box = section(FACTOR);
  await press("Juntar uma chave de acesso", box);
  await press("Usar um código", box);
  // Without the app only a code from the paper works.
  fill({ "Código de recuperação": "ABCD-EFGH", "Nome desta chave": "PC" }, box);
  fill({ "A tua palavra-passe": password }, box);
  await press("Criar chave de acesso", box);
  await see("Este dispositivo já tem uma chave de acesso desta conta.");
  assert.deepEqual(app.sent("POST /auth/factor/passkeys/setup"), [{ password, code: "ABCD-EFGH" }]);
});

test("with two methods each one can go, and the passkey proves who asks", async () => {
  device();
  const both = { ...on, passkeys: [{ ...phone, last_used_at: null }] };
  let state: unknown = withPasskey;
  const passkeyRemove = `POST /auth/factor/passkeys/${ids.other}/remove`;
  const app = await open("/perfil/segundo-fator", {
    "GET /auth/factor": () => state,
    "POST /auth/factor/proof": options,
    "POST /auth/factor/setup": setup,
    "POST /auth/factor/confirm": () => {
      state = both;
      return { codes: [] };
    },
    "POST /auth/factor/app/remove": undefined,
    [passkeyRemove]: () => {
      state = on;
    },
  });
  const box = section(FACTOR);
  const proof = { password, passkey: signed };
  await press("Juntar a aplicação de códigos", box);
  fill({ "A tua palavra-passe": password }, box);
  await press("Ligar a aplicação", box);
  fill({ "Código da aplicação": "123456" }, box);
  await press("Confirmar", box);
  // The account keeps its recovery codes, so none are shown.
  await see("Um código de seis algarismos");
  assert.deepEqual(app.sent("POST /auth/factor/setup"), [proof]);
  await press("Tirar Aplicação de códigos", box);
  fill({ "A tua palavra-passe": password }, box);
  await press("Tirar", box);
  assert.deepEqual(app.sent("POST /auth/factor/app/remove"), [proof]);
  await press("Tirar Telemóvel", box);
  await see(/a chave de acesso Telemóvel/);
  fill({ "A tua palavra-passe": password }, box);
  await press("Tirar", box);
  assert.deepEqual(app.sent(passkeyRemove), [proof]);
  await see("Aplicação de códigos");
  assert.equal(screen.queryByText("Telemóvel"), null);
});
