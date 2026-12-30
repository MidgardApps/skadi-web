/** The own profile: how others see the account, how it signs in, and the way out. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Outlet } from "react-router";

import { ask } from "../../api/client.ts";
import { stopPush } from "../../push.ts";
import { forgetVault } from "../../vault/store.ts";
import { newPasswordOf } from "../../leaked.ts";
import { useAction, useServices } from "../context.tsx";
import { NewTeam } from "../Home.tsx";
import { Action, Form, Input, TextArea, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page, Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { Tabs, type Tab } from "../parts/Tabs.tsx";
import { useMe } from "../session.tsx";
import { Proof, useProve } from "./Proof.tsx";
import { useLogout } from "./signOut.ts";
import { Alias, aliasOf, NewPassword } from "./SignUp.tsx";
import { useWipe } from "./wipe.ts";

const TABS: readonly Tab[] = [
  { to: "/perfil", label: "Nome", icon: ICONS.name },
  { to: "/perfil/visibilidade", label: "Visibilidade", icon: ICONS.visible },
  { to: "/perfil/palavra-passe", label: "Palavra-passe", icon: ICONS.password },
  { to: "/perfil/segundo-fator", label: "Segundo fator", icon: ICONS.factor },
  { to: "/perfil/dispositivos", label: "Dispositivos", icon: ICONS.devices },
];

/** The frame of the pages of the profile. */
export function ProfileFrame() {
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
      title="Perfil"
      intro={me.email}
      actions={
        <>
          {me.app_admin ? (
            <Link to="/administracao" className={buttonClass("quiet")}>
              <ICONS.admin aria-hidden="true" className="size-4" />
              Administração
            </Link>
          ) : null}
          <Action icon={ICONS.leave} busy={leave.busy} onClick={() => leave.act()}>
            Sair
          </Action>
        </>
      }
    >
      <Failure text={leave.error} />
      <Tabs label="Perfil" tabs={TABS} exact="/perfil" />
      <Outlet />
    </Page>
  );
}

/** The names of the account, a new team, and the end of the account. */
export function NamePage() {
  const { may_create_teams } = useMe();
  return (
    <>
      <Name />
      <ResultNames />
      {may_create_teams ? <NewTeam /> : null}
      <Farewell />
    </>
  );
}

function Name() {
  const { api } = useServices();
  const { alias, alias_chosen } = useMe();
  const rename = useAction((form: FormData) =>
    ask(api.PATCH("/api/v1/auth/me", { body: { alias: aliasOf(form) } })),
  );
  return (
    <Section
      title="Nome"
      icon={ICONS.name}
      intro={alias_chosen ? undefined : `Não escolheste um nome. Os outros veem-te como ${alias}.`}
    >
      <Form
        onSubmit={rename.act}
        submit="Guardar nome"
        icon={ICONS.save}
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
      icon={ICONS.medal}
      intro="Como apareces nas listas públicas de resultados. Serve para encontrar a tua linha: o Skadi pode procurar estes nomes nas listas públicas das provas em que te inscreves, e os administradores da equipa veem-nos. Se não quiseres, deixa vazio."
    >
      <Loaded query={query}>
        {({ names }) => (
          <Form
            key={names.join()}
            onSubmit={save.act}
            submit="Guardar nomes"
            icon={ICONS.save}
            busy={save.busy}
            error={save.error}
            look="quiet"
          >
            <TextArea
              label="Um nome por linha, até cinco"
              name="names"
              rows={3}
              defaultValue={names.join("\n")}
            />
          </Form>
        )}
      </Loaded>
    </Section>
  );
}

/** Change the password that signs in. */
export function PasswordPage() {
  const { api } = useServices();
  const change = useAction(async (form: FormData) =>
    ask(
      api.POST("/api/v1/auth/password/change", {
        body: { current: String(form.get("current")), password: await newPasswordOf(form) },
      }),
    ),
  );
  return (
    <Section
      title="Palavra-passe da conta"
      icon={ICONS.password}
      intro={
        <>
          Serve para entrares. O cofre tem uma palavra-passe só dele, que mudas em{" "}
          <Link to="/cofre/seguranca" className="font-semibold text-link underline">
            Cofre, Segurança e cópias
          </Link>
          .
        </>
      }
    >
      {change.done ? <Message tone="good">A palavra-passe mudou.</Message> : null}
      <Form
        onSubmit={change.act}
        submit="Mudar palavra-passe"
        icon={ICONS.save}
        busy={change.busy}
        error={change.error}
      >
        <Input
          label="Palavra-passe atual"
          name="current"
          type="password"
          autoComplete="current-password"
          required
        />
        <NewPassword label="Nova palavra-passe" />
      </Form>
    </Section>
  );
}

function Farewell() {
  const { api } = useServices();
  const { id } = useMe();
  const { wipe, signedOut } = useWipe();
  const [sure, setSure] = useState(false);
  const prove = useProve();
  const remove = useAction(
    async (form: FormData) => {
      await ask(api.POST("/api/v1/auth/me/delete", { body: await prove(form) }));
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
      icon={ICONS.remove}
      intro="Apaga a conta, as inscrições, os resultados, as partilhas e a cópia do cofre. Não há volta atrás."
    >
      {sure ? (
        <Form
          onSubmit={remove.act}
          submit="Apagar para sempre"
          icon={ICONS.remove}
          busy={remove.busy}
          error={remove.error}
          look="danger"
        >
          <Proof />
        </Form>
      ) : (
        <Action look="danger" icon={ICONS.remove} onClick={() => setSure(true)}>
          Apagar a conta
        </Action>
      )}
    </Section>
  );
}
