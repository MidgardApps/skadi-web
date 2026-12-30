import assert from "node:assert/strict";
import test from "node:test";
import { screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { control, fill, open, press, Reply, section, see, type Routes } from "../../test/app.tsx";
import { ids, inDays, me } from "../../test/data.ts";

const ADMIN = { ...me(), app_admin: true };
const HOME = "/administracao";
const PROOF = { "A tua palavra-passe": "tres palavras soltas", Código: "123456" };
const SENT = { password: "tres palavras soltas", code: "123456" };

const service: Schemas["ServiceState"] = {
  version: "1.14.0",
  registration_open: false,
  results_fetch: true,
  races: 812,
  jobs: [
    { kind: "mail", waiting: 0, failed: 2, last_done_at: inDays(0), last_error: "SMTPError" },
    { kind: "later", waiting: 3, failed: 0, last_done_at: null, last_error: null },
  ],
};
const rui: Schemas["AccountView"] = {
  id: ids.rui,
  email: "rui@example.org",
  alias: "Rui",
  state: "active",
  may_create_teams: false,
  app_admin: false,
  second_factor: false,
  created_at: inDays(-40),
  last_seen_at: inDays(-1),
};
const ana: Schemas["AccountView"] = {
  ...rui,
  id: ids.ana,
  email: "ana@example.org",
  alias: "Ana",
  may_create_teams: true,
  app_admin: true,
  second_factor: true,
  last_seen_at: null,
};
const none: Schemas["ModelView"] = {
  provider: null,
  model: "",
  daily_calls: 10,
  calls_today: 0,
  key_set_at: null,
  key_unreadable: false,
  test_state: "none",
  test_note: "",
  tested_at: null,
  providers: [
    { code: "gemini", models: ["gemini-3.1-flash-lite"] },
    { code: "anthropic", models: ["claude-haiku-5-5"] },
    { code: "openai", models: [] },
  ],
};
const chosen: Schemas["ModelView"] = {
  ...none,
  provider: "gemini",
  model: "gemini-3.1-flash-lite",
  calls_today: 3,
  key_set_at: inDays(-2),
};

const routes = (change: Routes = {}): Routes => ({
  "GET /auth/me": ADMIN,
  "GET /auth/factor": { on: true, recovery_codes_left: 8, app: true, passkeys: [] },
  "GET /admin/state": service,
  "GET /admin/accounts": { accounts: [ana, rui], total: 2 },
  "GET /admin/invitations": [],
  "GET /admin/model": none,
  "GET /admin/actions": [],
  ...change,
});

test("only an app admin finds the pages, and only with a second factor", async () => {
  await open("/perfil", { "GET /auth/me": me("admin") });
  assert.equal(screen.queryByRole("link", { name: "Administração" }), null);
  const app = await open(HOME, { "GET /auth/me": me("admin") });
  await see("Página não encontrada");
  assert.ok(!app.server.calls.some((call) => call.name.includes("/admin/")));
  const needed = new Reply(403, "second_factor_needed", "Liga primeiro o segundo fator.");
  await open(HOME, routes({ "GET /admin/state": needed, "GET /admin/accounts": needed }));
  await see("Falta o segundo fator");
  await see(/sai e entra outra vez/);
  await open("/perfil", routes());
  await press("Administração", screen.getByRole("main"));
  await see("As contas e o serviço. Os dados das equipas não aparecem aqui.");
});

test("an account is found, blocked, and unblocked, with the password and a code", async () => {
  const box = { account: rui };
  const block = `POST /admin/accounts/${ids.rui}/block`;
  const unblock = `POST /admin/accounts/${ids.rui}/unblock`;
  const asked: (string | null)[] = [];
  const app = await open(
    HOME,
    routes({
      "GET /admin/accounts": ({ query }: { query: URLSearchParams }) => {
        asked.push(query.get("q"));
        return query.get("q") === "nada"
          ? { accounts: [], total: 0 }
          : { accounts: [ana, box.account], total: 300 };
      },
      [block]: () => {
        box.account = { ...rui, state: "blocked" };
      },
      [unblock]: () => {
        box.account = rui;
      },
    }),
  );
  await see("300 contas. Aqui estão as primeiras 2.");
  // Another app admin changes only on the server.
  assert.equal(screen.queryByRole("button", { name: "Bloquear Ana" }), null);
  await press("Bloquear Rui");
  assert.deepEqual(app.sent(block), []);
  fill(PROOF);
  await press("Bloquear", section("Contas"));
  assert.deepEqual(app.sent(block), [SENT]);
  await see("Bloqueada");
  assert.equal(screen.queryByRole("button", { name: /Nova palavra-passe/ }), null);
  await press("Desbloquear Rui");
  await press("Cancelar");
  await press("Desbloquear Rui");
  fill(PROOF);
  await press("Desbloquear", section("Contas"));
  assert.deepEqual(app.sent(unblock), [SENT]);
  await see("Rui");
  fill({ "Procurar por nome ou e-mail": " nada " });
  await see("Nenhuma conta com este texto");
  assert.equal(asked.at(-1), "nada");
});

test("an account gets a link for a new password, and the right to create teams", async () => {
  const box = { account: rui };
  const link = `POST /admin/accounts/${ids.rui}/password-link`;
  const teams = `PUT /admin/accounts/${ids.rui}/teams`;
  const app = await open(
    HOME,
    routes({
      "GET /admin/accounts": () => ({ accounts: [box.account], total: 1 }),
      [link]: null,
      [teams]: ({ body }: { body: unknown }) => {
        const { allowed } = body as Schemas["TeamPermission"];
        box.account = { ...rui, may_create_teams: allowed };
      },
    }),
  );
  await press(/Nova palavra-passe/);
  assert.equal(app.sent(link).length, 1);
  await see(/A ligação já vai a caminho de rui@example.org/);
  for (const [name, submit, allowed] of [
    ["Deixar criar equipas: Rui", "Deixar", true],
    ["Não deixar criar equipas: Rui", "Não deixar", false],
  ] as const) {
    await press(name);
    fill(PROOF);
    await press(submit);
    assert.deepEqual(app.sent(teams).at(-1), { ...SENT, allowed });
  }
});

test("somebody without a team is invited, and a wrong password says so", async () => {
  const invite = "POST /admin/accounts";
  const app = await open(
    HOME,
    routes({ [invite]: new Reply(403, "wrong_password", "A palavra-passe não está certa.") }),
  );
  await press("Convidar");
  fill({ "E-mail": "eva@example.org", ...PROOF });
  await press("Enviar convite");
  await see("A palavra-passe não está certa.");
  app.server.table[invite] = null;
  await press("Enviar convite");
  assert.deepEqual(app.sent(invite).at(-1), { ...SENT, email: "eva@example.org", alias: null });
  await see("O convite já vai a caminho.");
});

test("the invitations of every team show their state", async () => {
  const row: Schemas["AnyInvitation"] = {
    id: ids.other,
    email: "eva@example.org",
    team: "Lebres",
    role: "admin",
    expires_at: inDays(5),
    state: "sent",
  };
  await open(
    `${HOME}/convites`,
    routes({
      "GET /admin/invitations": [
        row,
        { ...row, id: ids.third, email: "gil@example.org", role: "athlete", state: "failed" },
      ],
    }),
  );
  await see(/Lebres, administração\. E-mail enviado/);
  await see(/Lebres, atleta\. O e-mail falhou/);
  assert.equal(screen.getAllByText("Com problema").length, 1);
  await open(`${HOME}/convites`, routes());
  await see("Sem convites por aceitar");
});

test("a model is chosen with its key, and the key does not come back", async () => {
  const box = { model: none };
  const save = "PUT /admin/model";
  const app = await open(
    `${HOME}/modelos`,
    routes({ "GET /admin/model": () => box.model, [save]: () => (box.model = chosen) }),
  );
  await see("Desligado");
  assert.equal(control("Modelo").value, "gemini-3.1-flash-lite");
  fill({ Fornecedor: "anthropic" });
  assert.equal(control("Modelo").value, "claude-haiku-5-5");
  assert.equal(control("Chave do fornecedor").required, true);
  fill({ "Chave do fornecedor": "an-invented-key", "Perguntas por dia": "5", ...PROOF });
  await press("Guardar modelo");
  assert.deepEqual(app.sent(save), [
    {
      ...SENT,
      provider: "anthropic",
      model: "claude-haiku-5-5",
      daily_calls: 5,
      api_key: "an-invented-key",
    },
  ]);
  await see("3 de 10");
  assert.equal(control("Chave do fornecedor").value, "");
  // The stored key stays for the same provider, and never goes to another one.
  assert.equal(control("Chave do fornecedor").required, false);
  fill(PROOF);
  await press("Guardar modelo");
  assert.equal("api_key" in (app.sent(save)[1] as object), false);
  fill({ Fornecedor: "openai" });
  assert.equal(control("Chave do fornecedor").required, true);
  assert.equal(control("Modelo").value, "");
});

test("a test says how it ended, and a model is turned off with its key", async () => {
  const box = { model: chosen };
  const forget = "POST /admin/model/forget";
  const app = await open(
    `${HOME}/modelos`,
    routes({
      "GET /admin/model": () => box.model,
      "POST /admin/model/test": () => {
        box.model = { ...chosen, test_state: "failed", test_note: "HTTP 401" };
        return null;
      },
      [forget]: () => {
        box.model = none;
      },
    }),
  );
  await press("Testar o modelo");
  await see("O teste falhou. O fornecedor recusou a chave.");
  await press("Desligar");
  fill(PROOF, section("Modelo dos resultados"));
  await press("Apagar modelo e chave");
  assert.deepEqual(app.sent(forget), [SENT]);
  await see("Escolher um modelo");
  for (const [state, note, text] of [
    ["works", "812 ms", "O modelo respondeu bem, em 812 ms."],
    ["failed", "ConnectError", "O teste falhou. Motivo: ConnectError."],
    ["waiting", "", "O teste está a correr…"],
  ] as const) {
    const model = { ...chosen, key_unreadable: true, test_state: state, test_note: note };
    await open(`${HOME}/modelos`, routes({ "GET /admin/model": model }));
    await see(text);
    await see("A chave guardada já não se lê. Escreve-a outra vez.");
  }
});

test("the state shows the jobs and what admins did", async () => {
  const at = inDays(-1);
  await open(
    `${HOME}/estado`,
    routes({
      "GET /admin/actions": [
        { at, action: "blocked", admin: "Ana", user_id: ids.rui, user: "Rui" },
        { at, action: "admin_given", admin: null, user_id: ids.ana, user: "Ana" },
        { at, action: "model_chosen", admin: "Ana", user_id: null, user: null },
      ],
    }),
  );
  const jobs = within(screen.getByRole("table"));
  assert.ok(jobs.getByRole("row", { name: /^E-mails Último erro: SMTPError 0 2/ }));
  // A kind that this version does not know keeps its code.
  assert.ok(jobs.getByRole("row", { name: /^later 3 0 Ainda nenhum/ }));
  await see("Bloqueou a conta: Rui");
  await see("Tornou administrador da aplicação: Ana");
  await see("Escolheu o modelo");
  await see(/no servidor$/);
  await open(`${HOME}/estado`, routes());
  await see("Ainda nada foi mudado");
});
