import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { ask } from "../../api/client.ts";
import { formatMoment } from "../../format.ts";
import { stopPush } from "../../push.ts";
import { forgetVault } from "../../vault/store.ts";
import { useAction, useServices } from "../context.tsx";
import { NewTeam } from "../Home.tsx";
import { Action, Form, Input, value } from "../parts/Form.tsx";
import { Badge, Page, Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import { useVault } from "../vault/VaultProvider.tsx";
import { useLogout, useSignedOut } from "./signOut.ts";
import { Alias, aliasOf, NewPassword } from "./SignUp.tsx";

/**
 * Lock the vault and drop every answer that was read, which a sign-out and a deleted account both need.
 * `signedOut` also says that nobody is signed in, so the sign-in page opens.
 */
function useWipe() {
  const { lock } = useVault();
  const client = useQueryClient();
  const wipe = useCallback(() => {
    lock();
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
  }, [client, lock]);
  return { wipe, signedOut: useSignedOut() };
}

/** The account: name, names in results, password, devices, and the way out. */
export function Account() {
  const me = useMe();
  const logout = useLogout();
  const { wipe, signedOut } = useWipe();
  const leave = useAction(
    async () => {
      // The vault locks and the answers go even when the request fails.
      try {
        await logout();
      } finally {
        wipe();
      }
    },
    () => signedOut(),
  );
  return (
    <Page
      title="Conta"
      intro={me.email}
      actions={
        <Action busy={leave.busy} onClick={() => leave.act()}>
          Sair
        </Action>
      }
    >
      <Failure text={leave.error} />
      <Profile />
      <ResultNames />
      <Password />
      <Devices />
      <NewTeam />
      <Farewell />
    </Page>
  );
}

function Profile() {
  const { api } = useServices();
  const { alias, alias_chosen } = useMe();
  const rename = useAction((form: FormData) =>
    ask(api.PATCH("/api/v1/auth/me", { body: { alias: aliasOf(form) } })),
  );
  return (
    <Section
      title="Nome"
      intro={alias_chosen ? undefined : `Não escolheste um nome. Os outros veem-te como ${alias}.`}
    >
      <Form
        onSubmit={rename.act}
        submit="Guardar nome"
        busy={rename.busy}
        error={rename.error}
        look="quiet"
      >
        <Alias initial={alias_chosen ? alias : ""} />
      </Form>
    </Section>
  );
}

function ResultNames() {
  const { api, read } = useServices();
  const query = useQuery(read.resultNames());
  const save = useAction((form: FormData) => {
    const names = value(form, "names")
      .split("\n")
      .map((name) => name.trim())
      .filter(Boolean);
    return ask(api.PUT("/api/v1/me/result-names", { body: { names } }));
  });
  return (
    <Section
      title="Nomes nos resultados"
      intro="Como apareces nas listas públicas de resultados. Serve para encontrar a tua linha: o Skadi pode procurar estes nomes nas listas públicas das provas em que te inscreves, e os administradores da equipa veem-nos. Se não quiseres, deixa vazio."
    >
      <Loaded query={query}>
        {({ names }) => (
          <Form
            key={names.join()}
            onSubmit={save.act}
            submit="Guardar nomes"
            busy={save.busy}
            error={save.error}
            look="quiet"
          >
            <label className="block space-y-1 text-sm font-medium text-ink">
              Um nome por linha, até cinco
              <textarea
                name="names"
                rows={3}
                defaultValue={names.join("\n")}
                className="w-full rounded-lg border border-edge bg-surface px-3 py-2 text-base sm:text-sm"
              />
            </label>
          </Form>
        )}
      </Loaded>
    </Section>
  );
}

function Password() {
  const { api } = useServices();
  const change = useAction((form: FormData) =>
    ask(
      api.POST("/api/v1/auth/password/change", {
        body: { current: String(form.get("current")), password: String(form.get("password")) },
      }),
    ),
  );
  return (
    <Section
      title="Palavra-passe"
      intro="A frase-passe do cofre é outra. Muda-a na página do cofre."
    >
      {change.done ? <Message tone="good">A palavra-passe mudou.</Message> : null}
      <Form
        onSubmit={change.act}
        submit="Mudar palavra-passe"
        busy={change.busy}
        error={change.error}
        look="quiet"
      >
        <Input
          label="Palavra-passe atual"
          name="current"
          type="password"
          autoComplete="current-password"
          required
        />
        <NewPassword />
      </Form>
    </Section>
  );
}

function Devices() {
  const { api, read } = useServices();
  const query = useQuery(read.sessions());
  const close = useAction((id: string) =>
    ask(api.DELETE("/api/v1/auth/sessions/{session_id}", { params: { path: { session_id: id } } })),
  );
  return (
    <Section title="Dispositivos com sessão aberta">
      <Failure text={close.error} />
      <Loaded query={query}>
        {(sessions) => (
          <ul className="divide-y divide-line text-sm">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span className="text-ink">
                  {session.device || (session.client === "web" ? "Navegador" : "Telemóvel")}
                  <span className="block text-xs text-soft">
                    Última utilização: {formatMoment(session.last_seen_at)}
                  </span>
                </span>
                {session.current ? (
                  <Badge tone="good">Este dispositivo</Badge>
                ) : (
                  <Action busy={close.busy} onClick={() => close.act(session.id)}>
                    Terminar sessão
                  </Action>
                )}
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </Section>
  );
}

function Farewell() {
  const { api } = useServices();
  const { id } = useMe();
  const { wipe, signedOut } = useWipe();
  const [sure, setSure] = useState(false);
  const remove = useAction(
    async (form: FormData) => {
      await ask(
        api.POST("/api/v1/auth/me/delete", { body: { password: String(form.get("password")) } }),
      );
      await forgetVault(id);
      // The account is gone from the server, and only this browser still has its subscription.
      await stopPush(async () => undefined).catch(() => undefined);
      wipe();
    },
    () => signedOut(),
  );
  return (
    <Section
      title="Apagar a conta"
      intro="Apaga a conta, as inscrições, os resultados, as partilhas e a cópia do cofre. Não há volta atrás."
    >
      {sure ? (
        <Form
          onSubmit={remove.act}
          submit="Apagar para sempre"
          busy={remove.busy}
          error={remove.error}
          look="danger"
        >
          <Input
            label="Palavra-passe"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </Form>
      ) : (
        <Action look="danger" onClick={() => setSure(true)}>
          Apagar a conta
        </Action>
      )}
    </Section>
  );
}
