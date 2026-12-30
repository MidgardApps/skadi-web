/** Open the whole app in jsdom with a fake server. */

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";

import { createApi } from "../api/client.ts";
import { App } from "../ui/App.tsx";
import { newClient } from "../ui/context.tsx";
import { address, consent, ids, me, team } from "./data.ts";

interface Call {
  /** Method and path without the version, such as `GET /teams/1`. */
  name: string;
  body: unknown;
  query: URLSearchParams;
}

/** An answer with a status, for errors. */
export class Reply {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, code: string, title = "Não deu.") {
    this.status = status;
    this.body = { status, code, title };
  }
}

export type Routes = Record<string, unknown | ((call: Call) => unknown)>;

const DEFAULTS: Routes = {
  "GET /me/notices": { unread: 0, items: [] },
  "GET /me/vault": null,
  "GET /me/questions": [],
  "GET /me/envelopes": [],
  "GET /me/result-names": { names: [] },
  "GET /auth/sessions": [],
  "GET /auth/factor": { on: false, recovery_codes_left: 0, app: false, passkeys: [] },
  [`GET /teams/${ids.team}`]: { ...team, role: "athlete" },
  [`GET /teams/${ids.team}/sections`]: [],
  [`GET /teams/${ids.team}/profiles`]: [],
  [`GET /teams/${ids.team}/profiles/consent`]: consent,
  [`GET /teams/${ids.team}/profiles/me/address`]: address,
};

/** Build a fetch function that answers from a table. */
function fakeServer(routes: Routes) {
  const table: Routes = { "GET /auth/me": me(), ...DEFAULTS, ...routes };
  const calls: Call[] = [];
  const answer = async (input: RequestInfo | URL): Promise<Response> => {
    const request = input as Request;
    const url = new URL(request.url);
    const text = await request.text();
    const call = {
      name: `${request.method} ${url.pathname.replace("/api/v1", "")}`,
      body: text ? (JSON.parse(text) as unknown) : null,
      query: url.searchParams,
    };
    calls.push(call);
    const found = table[call.name];
    const value: unknown =
      typeof found === "function" ? await (found as (call: Call) => unknown)(call) : found;
    if (value === undefined && !(call.name in table)) {
      return Response.json(new Reply(404, "not_found", `Sem resposta para ${call.name}`).body, {
        status: 404,
      });
    }
    if (value instanceof Reply) {
      return Response.json(value.body, { status: value.status });
    }
    return value === undefined ? new Response(null, { status: 204 }) : Response.json(value);
  };
  return { fetch: answer as typeof fetch, calls, table };
}

const place = {
  current: "",
  go: null as ((path: string) => void) | null,
  back: null as (() => void) | null,
};
let client = newClient();

function Place() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    place.current = pathname + search + hash;
    place.go = (path) => void navigate(path);
    place.back = () => void navigate(-1);
  });
  return null;
}

/** Open a page, and return what a test needs to use it. */
export async function open(path: string, routes: Routes = {}) {
  cleanup();
  const server = fakeServer(routes);
  client = newClient();
  render(
    <MemoryRouter initialEntries={[path]}>
      <App api={createApi("http://127.0.0.1", server.fetch)} client={client} />
      <Place />
    </MemoryRouter>,
  );
  await settle();
  return {
    server,
    place: () => place.current,
    /** Go to a page and wait for nothing, so that work from the page before still runs. */
    jump: (path: string) => act(() => place.go?.(path)),
    /** Follow a link inside the app, so an open vault stays open. */
    go: async (path: string) => {
      act(() => place.go?.(path));
      await settle();
    },
    /** Go back, as with the button of the browser. */
    back: async () => {
      act(() => place.back?.());
      await settle();
    },
    /** Return the bodies that a route received. */
    sent: (name: string) =>
      server.calls.filter((call) => call.name === name).map((call) => call.body),
  };
}

const busy = () =>
  client.isFetching() + client.isMutating() > 0 || screen.queryByText("A carregar…") !== null;

/** Let the timers and the answers that are ready run. */
async function tick(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
}

/** Wait until nothing is loading and no action runs. Encryption can take long on a busy computer. */
export async function settle(): Promise<void> {
  do {
    await tick();
    await waitFor(
      () => {
        if (busy()) {
          throw new Error("still loading");
        }
      },
      { timeout: 10_000 },
    );
    // An answer can show a part that asks for more, so the page has to stay quiet.
    await tick();
  } while (busy());
}

/** Press a button, or follow a link. */
export async function press(
  name: string | RegExp,
  scope: HTMLElement = document.body,
): Promise<void> {
  const inside = within(scope);
  const target = inside.queryByRole("button", { name }) ?? inside.getByRole("link", { name });
  fireEvent.click(target);
  await settle();
}

const CONTROLS = "input,select,textarea";

/** Find a field by its label. A label that is exactly this text wins. */
export function control(label: string, scope: HTMLElement = document.body): HTMLInputElement {
  const inside = within(scope);
  const exact = inside.queryAllByLabelText(label, { selector: CONTROLS })[0];
  return (exact ??
    inside.getByLabelText(label, { exact: false, selector: CONTROLS })) as HTMLInputElement;
}

/** Fill in fields by their labels. A boolean sets a checkbox. */
export function fill(
  values: Record<string, string | boolean | File>,
  scope: HTMLElement = document.body,
): void {
  for (const [label, value] of Object.entries(values)) {
    const field = control(label, scope);
    if (typeof value === "object") {
      fireEvent.change(field, { target: { files: [value] } });
    } else if (typeof value === "boolean") {
      if (field.checked !== value) {
        fireEvent.click(field);
      }
    } else {
      fireEvent.change(field, { target: { value } });
    }
  }
}

/** Choose a date by its parts, and the time when the value has one. */
export function chooseDate(label: string, value: string, scope: HTMLElement = document.body): void {
  const names = ["ano", "mês", "dia", "hora", "minuto"];
  value.split(/[-T:]/).forEach((part, at) => fill({ [`${label}: ${names[at]}`]: part }, scope));
}

/** Return the value that the form gets from a date. */
export function dateOf(label: string, scope: HTMLElement = document.body): string {
  const box = within(scope).getByRole("group", { name: label });
  return box.querySelector<HTMLInputElement>("input[type=hidden]")!.value;
}

/** Wait until a check passes, such as for work that takes the device a moment. */
export async function until(check: () => void): Promise<void> {
  await waitFor(check, { timeout: 5000 });
}

/** Wait for a text. */
export async function see(text: string | RegExp): Promise<HTMLElement> {
  return (await screen.findAllByText(text, {}, { timeout: 5000 }))[0]!;
}

/** Return the section with a heading. */
export function section(name: string): HTMLElement {
  return screen.getByRole("region", { name });
}
