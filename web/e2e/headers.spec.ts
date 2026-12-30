import { connect, type Socket } from "node:net";

import type { APIResponse } from "@playwright/test";

import { expect, test } from "./fixtures.ts";

// What every answer of the web image carries (WEB-SEC-001, WEB-SEC-002). The tests read the
// built nginx image, one request for each kind of location, because a nested block drops an
// inherited header.
const HEADERS: Record<string, string> = {
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self' https://api.pwnedpasswords.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; worker-src 'self'; manifest-src 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
};

// The JSON of the API needs no script and no style, so its policy allows nothing.
const API_HEADERS: Record<string, string> = {
  ...HEADERS,
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
};

function expectHardened(response: APIResponse, where: string, wanted = HEADERS): void {
  const headers = response.headers();
  for (const [name, value] of Object.entries(wanted)) {
    // A header that came twice would read "a, a" here.
    expect(headers[name], `${name} on ${where}`).toBe(value);
  }
  expect(headers["server"] ?? "", `the server names no version on ${where}`).not.toMatch(/\d/);
}

test("the page, its assets, the worker, the API, and an unknown address carry the headers", async ({
  request,
}) => {
  const home = await request.get("/");
  expect(home.status()).toBe(200);
  expectHardened(home, "/");
  expect(home.headers()["cache-control"]).toBe("no-cache");

  const html = await home.text();
  const script = /\/assets\/[\w.-]+\.js/.exec(html)?.[0] ?? "";
  expect(script, "the page names a hashed script").not.toBe("");
  const asset = await request.get(script);
  expect(asset.status()).toBe(200);
  expectHardened(asset, script);

  const worker = await request.get("/sw.js");
  expect(worker.status()).toBe(200);
  expectHardened(worker, "/sw.js");
  expect(worker.headers()["cache-control"]).toBe("no-cache");

  const health = await request.get("/api/v1/health");
  expect(health.status()).toBe(200);
  expectHardened(health, "/api/v1/health", API_HEADERS);
  const refused = await request.post("/api/v1/auth/login", { data: "x".repeat(5_000_000) });
  expect(refused.status()).toBe(413);
  expectHardened(refused, "a body that nginx refuses", API_HEADERS);

  const unknown = await request.get("/no-such-page");
  expectHardened(unknown, "/no-such-page");
});

test("a missing asset is a 404 that names no version", async ({ request }) => {
  for (const path of ["/assets/no-such-file.js", "/assets/no-such-file.mjs"]) {
    const missing = await request.get(path);
    expect(missing.status()).toBe(404);
    expectHardened(missing, path);
    expect(await missing.text()).not.toMatch(/nginx\/\d/);
  }
});

test("400 clients that never finish their request keep nobody else out", async ({
  request,
  baseURL,
}) => {
  const { hostname, port } = new URL(baseURL ?? "");
  const slow = await Promise.all(
    Array.from(
      { length: 400 },
      () =>
        new Promise<Socket>((resolve, reject) => {
          const socket = connect(Number(port), hostname, () => {
            socket.write("GET / HTTP/1.1\r\nHost: x\r\nX-Slow: ");
            resolve(socket);
          });
          socket.on("error", reject);
        }),
    ),
  );
  try {
    expect((await request.get("/api/v1/health")).status()).toBe(200);
  } finally {
    slow.forEach((socket) => socket.destroy());
  }
});
