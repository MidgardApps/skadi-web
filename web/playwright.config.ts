import { defineConfig, devices } from "@playwright/test";

/**
 * The address of a visitor, as the tunnel would report it, because the API counts the sign-ins from an address.
 * `person` in e2e/people.ts gives another one to each person.
 */
const visitor = (address: string) => ({ extraHTTPHeaders: { "X-Forwarded-For": address } });

/** The browser tests. `scripts/e2e.sh` starts the stack that they need. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 2,
  timeout: 120_000,
  forbidOnly: true,
  reporter: [["list"]],
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:5183",
    locale: "pt-PT",
    timezoneId: "Europe/Lisbon",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...visitor("203.0.113.1") } },
    // The tests of the pages set their own widths.
    {
      name: "mobile",
      testIgnore: /pages.*\.spec\.ts/,
      use: { ...devices["Pixel 7"], ...visitor("203.0.113.2") },
    },
  ],
});
