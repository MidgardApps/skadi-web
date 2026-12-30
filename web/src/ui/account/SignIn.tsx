import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";
import { CodeInput } from "./Proof.tsx";

/** Return the page to open after signing in. Only addresses of this app count. */
function destination(from: string | null): string {
  return from !== null && /^\/(?![/\\])/.test(from) ? from : "/";
}

/** Return what follows a complete sign-in. */
function useEnter(): () => void {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const cache = useQueryClient();
  return () => {
    // Nothing that another account read may stay.
    cache.clear();
    void navigate(destination(search.get("from")), { replace: true });
  };
}

/** Sign in with e-mail and password, and with a code when the account has a second factor. */
export function SignIn() {
  // It proves the password for a few minutes, so it stays in memory and never in an address.
  const [challenge, setChallenge] = useState<string | null>(null);
  return challenge === null ? (
    <PasswordStep onChallenge={setChallenge} />
  ) : (
    <CodeStep challenge={challenge} onBack={() => setChallenge(null)} />
  );
}

function PasswordStep({ onChallenge }: { onChallenge: (challenge: string) => void }) {
  const { api } = useServices();
  const enter = useEnter();
  const login = useAction(
    (form: FormData) =>
      ask(
        api.POST("/api/v1/auth/login", {
          body: { email: value(form, "email"), password: String(form.get("password")) },
        }),
      ),
    ({ challenge }) => {
      if (challenge) {
        onChallenge(challenge);
      } else {
        enter();
      }
    },
  );
  return (
    <Page title="Entrar" width="narrow">
      <Form
        icon={ICONS.enter}
        onSubmit={login.act}
        submit="Entrar"
        busy={login.busy}
        error={login.error}
        extra={
          <Link to="/recuperar" className={buttonClass("link")}>
            Esqueci-me da palavra-passe
          </Link>
        }
      >
        <Input label="E-mail" name="email" type="email" autoComplete="username" required />
        <Input
          label="Palavra-passe"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </Form>
      <p className="text-sm text-soft">
        Ainda não tens conta?{" "}
        <Link to="/criar-conta" className={buttonClass("link")}>
          Criar conta
        </Link>
      </p>
    </Page>
  );
}

/** The button that had the focus is gone, so the new field takes it. */
const takeFocus = (field: HTMLInputElement | null) => field?.focus();

function CodeStep({ challenge, onBack }: { challenge: string; onBack: () => void }) {
  const { api } = useServices();
  const enter = useEnter();
  const [recovery, setRecovery] = useState(false);
  const login = useAction(
    (form: FormData) =>
      ask(api.POST("/api/v1/auth/login/code", { body: { challenge, code: value(form, "code") } })),
    enter,
  );
  return (
    <Page
      title="Segundo fator"
      width="narrow"
      intro={
        recovery
          ? "Escreve um dos códigos de recuperação que guardaste. Cada um serve uma vez."
          : "Escreve o código que a aplicação do teu telemóvel mostra agora."
      }
    >
      <Form
        icon={ICONS.enter}
        onSubmit={login.act}
        submit="Entrar"
        busy={login.busy}
        error={login.error}
        extra={<Action onClick={onBack}>Voltar atrás</Action>}
      >
        {recovery ? (
          <CodeInput key="recovery" ref={takeFocus} label="Código de recuperação" />
        ) : (
          <CodeInput
            key="app"
            ref={takeFocus}
            label="Código da aplicação"
            inputMode="numeric"
            maxLength={7}
          />
        )}
      </Form>
      <Action look="link" onClick={() => setRecovery(!recovery)}>
        {recovery ? "Usar o código da aplicação" : "Usar um código de recuperação"}
      </Action>
    </Page>
  );
}
