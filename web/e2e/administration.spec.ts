/**
 * The pages of an app admin, in a real browser. Only a command on the server makes one, so this
 * test says so in the answers of the API, with invented data. The API tests cover the real answers.
 */

import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures.ts";
import { person, press, section, signUp } from "./people.ts";
import { review } from "./review.ts";

const DAY = "2026-12-20T10:30:00Z";
const account = (id: number, alias: string, change = {}) => ({
  id: `00000000-0000-4000-8000-00000000000${id}`,
  email: `${alias.toLowerCase()}.exemplo@example.org`,
  alias,
  state: "active",
  may_create_teams: false,
  app_admin: false,
  second_factor: false,
  created_at: DAY,
  last_seen_at: DAY,
  ...change,
});

const ANSWERS: Record<string, unknown> = {
  accounts: {
    total: 4,
    accounts: [
      account(1, "Ana", { app_admin: true, second_factor: true, may_create_teams: true }),
      account(2, "Bernardo", { second_factor: true, may_create_teams: true }),
      account(3, "Carlota", { state: "blocked", last_seen_at: null }),
      account(4, "Duarte", { state: "unconfirmed", last_seen_at: null }),
    ],
  },
  invitations: [
    {
      id: account(5, "Eva").id,
      email: "eva.exemplo@example.org",
      team: "Trilhos da Serra",
      role: "admin",
      expires_at: DAY,
      state: "sent",
    },
    {
      id: account(6, "Gil").id,
      email: "gil.exemplo@example.org",
      team: "Corredores do Rio",
      role: "athlete",
      expires_at: DAY,
      state: "failed",
    },
  ],
  model: {
    provider: "gemini",
    model: "gemini-3.1-flash-lite",
    daily_calls: 10,
    calls_today: 2,
    key_set_at: DAY,
    key_unreadable: false,
    test_state: "works",
    test_note: "812 ms",
    tested_at: DAY,
    providers: [
      { code: "gemini", models: ["gemini-3.1-flash-lite"] },
      { code: "anthropic", models: ["claude-haiku-5-5"] },
    ],
  },
  state: {
    version: "1.14.0",
    registration_open: true,
    results_fetch: true,
    races: 812,
    jobs: [
      { kind: "catalog", waiting: 0, failed: 0, last_done_at: DAY, last_error: null },
      { kind: "mail", waiting: 1, failed: 2, last_done_at: DAY, last_error: "SMTPServerBusy" },
      { kind: "result_page", waiting: 0, failed: 0, last_done_at: null, last_error: null },
    ],
  },
  actions: [
    { at: DAY, action: "blocked", admin: "Ana", user_id: account(3, "").id, user: "Carlota" },
    { at: DAY, action: "admin_given", admin: null, user_id: account(1, "").id, user: "Ana" },
  ],
};

async function asAppAdmin(page: Page): Promise<void> {
  await page.route("**/api/v1/auth/me", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...(await answer.json()), app_admin: true } });
  });
  await page.route("**/api/v1/admin/**", (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-1) ?? "";
    return route.fulfill({ json: ANSWERS[name] });
  });
}

test("the administration fits, is accessible, and asks for the password", async ({ browser }) => {
  test.setTimeout(300_000);
  const page = await person(browser);
  await signUp(page, `administra-${Date.now()}@example.org`, "Ana");
  await asAppAdmin(page);
  await page.goto("/perfil");
  await page.locator("#content").getByRole("link", { name: "Administração" }).click();
  await expect(page.getByText("4 contas")).toBeVisible();
  await review(page, "administracao-contas");
  await press(page, "Bloquear Bernardo");
  await expect(section(page, "Contas").getByLabel("A tua palavra-passe")).toBeVisible();
  await review(page, "administracao-bloquear");
  for (const [path, ready] of [
    ["convites", "eva.exemplo@example.org"],
    ["modelos", "2 de 10"],
    ["estado", "Bloqueou a conta: Carlota"],
  ] as const) {
    await page.goto(`/administracao/${path}`);
    await expect(page.getByText(ready).first()).toBeVisible();
    await review(page, `administracao-${path}`);
  }
});
