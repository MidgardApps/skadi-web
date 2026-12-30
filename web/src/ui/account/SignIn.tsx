import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { ask } from "../../api/client.ts";
import { signWithPasskey } from "../../passkeyFactor.ts";
import { passkeysExist } from "../../vault/passkey.ts";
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

/** What the right password gives to an account with a second factor. */
interface Half {
  /** It proves the password for a few minutes, so it stays in memory and never in an address. */
  challenge: string;
  /** What the account has: `code` for an app, and `passkey`. Recovery codes always work. */
  methods: readonly string[];
}

/** Sign in with e-mail and password, and with the second factor when the account has one. */
export function SignIn() {
  const [half, setHalf] = useState<Half | null>(null);
  return half === null ? (
    <PasswordStep onHalf={setHalf} />
  ) : (
    <SecondStep {...half} onBack={() => setHalf(null)} />
  );
}

function PasswordStep({ onHalf }: { onHalf: (half: Half) => void }) {
  const { api } = useServices();
  const enter = useEnter();
  const login = useAction(
    (form: FormData) =>
      ask(
        api.POST("/api/v1/auth/login", {
          body: { email: value(form, "email"), password: String(form.get("password")) },
        }),
      ),
    ({ challenge, methods = ["code"] }) => {
      if (challenge) {
        onHalf({ challenge, methods });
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

type Way = "passkey" | "code" | "recovery";

const WAYS: Record<Way, { intro: string; change: string }> = {
  passkey: {
    intro: "Confirma com a tua chave de acesso, neste dispositivo ou noutro.",
    change: "Usar a chave de acesso",
  },
  code: {
    intro: "Escreve o código que a aplicação do teu telemóvel mostra agora.",
    change: "Usar o código da aplicação",
  },
  recovery: {
    intro: "Escreve um dos códigos de recuperação que guardaste. Cada um serve uma vez.",
    change: "Usar um código de recuperação",
  },
};

/** What this account can use in this browser, the easiest way first. */
function waysOf(methods: readonly string[]): Way[] {
  const known: [Way, boolean][] = [
    ["passkey", methods.includes("passkey") && passkeysExist()],
    ["code", methods.includes("code")],
    ["recovery", true],
  ];
  return known.filter(([, able]) => able).map(([way]) => way);
}

function SecondStep({ challenge, methods, onBack }: Half & { onBack: () => void }) {
  const ways = waysOf(methods);
  const [way, setWay] = useState<Way>(ways[0] ?? "recovery");
  const back = <Action onClick={onBack}>Voltar atrás</Action>;
  return (
    <Page title="Segundo fator" width="narrow" intro={WAYS[way].intro}>
      {way === "passkey" ? (
        <PasskeyForm challenge={challenge} back={back} />
      ) : (
        <CodeForm key={way} challenge={challenge} recovery={way === "recovery"} back={back} />
      )}
      <div className="flex flex-wrap gap-x-4">
        {ways
          .filter((other) => other !== way)
          .map((other) => (
            <Action key={other} look="link" onClick={() => setWay(other)}>
              {WAYS[other].change}
            </Action>
          ))}
      </div>
    </Page>
  );
}

function PasskeyForm({ challenge, back }: { challenge: string; back: ReactNode }) {
  const { api } = useServices();
  const enter = useEnter();
  const login = useAction(async () => {
    const options = await ask(
      api.POST("/api/v1/auth/login/passkey/options", { body: { challenge } }),
    );
    const passkey = await signWithPasskey(options);
    return ask(api.POST("/api/v1/auth/login/passkey", { body: { challenge, passkey } }));
  }, enter);
  return (
    <Form
      icon={ICONS.finger}
      onSubmit={() => login.act()}
      submit="Usar a chave de acesso"
      busy={login.busy}
      error={login.error}
      extra={back}
    >
      {null}
    </Form>
  );
}

function CodeForm({
  challenge,
  recovery,
  back,
}: {
  challenge: string;
  recovery: boolean;
  back: ReactNode;
}) {
  const { api } = useServices();
  const enter = useEnter();
  const login = useAction(
    (form: FormData) =>
      ask(api.POST("/api/v1/auth/login/code", { body: { challenge, code: value(form, "code") } })),
    enter,
  );
  return (
    <Form
      icon={ICONS.enter}
      onSubmit={login.act}
      submit="Entrar"
      busy={login.busy}
      error={login.error}
      extra={back}
    >
      {recovery ? (
        <CodeInput ref={takeFocus} label="Código de recuperação" />
      ) : (
        <CodeInput ref={takeFocus} label="Código da aplicação" inputMode="numeric" maxLength={7} />
      )}
    </Form>
  );
}
