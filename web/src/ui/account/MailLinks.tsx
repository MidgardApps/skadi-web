/** The pages that links in mails open. The token is in the fragment, which no server sees. */

import { Link, useLocation } from "react-router";

import { ask } from "../../api/client.ts";
import { newPasswordOf } from "../../leaked.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page } from "../parts/Page.tsx";
import { Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { NewPassword } from "./SignUp.tsx";

/** Read the token of a link. */
export function useLinkToken(): string {
  return useLocation().hash.slice(1);
}

const TO_SIGN_IN = (
  <Link to="/entrar" className={buttonClass()}>
    Entrar
  </Link>
);

/**
 * Confirm the address of a new account, and choose its password. Somebody else may have typed the one
 * of the registration, so only this one counts. Opening the page sends nothing: mail programs open links.
 */
export function Verify() {
  const { api } = useServices();
  const token = useLinkToken();
  const verify = useAction(async (form: FormData) =>
    ask(api.POST("/api/v1/auth/verify", { body: { token, password: await newPasswordOf(form) } })),
  );
  return (
    <Page title="Confirmar o endereço" width="narrow">
      {verify.done ? (
        <>
          <Message tone="good">O teu endereço está confirmado.</Message>
          {TO_SIGN_IN}
        </>
      ) : (
        <>
          <p className="text-sm text-soft">
            Escreve a palavra-passe com que queres entrar. Pode ser a que escolheste ao criar a
            conta, mas só conta a que escreveres aqui.
          </p>
          <Form
            icon={ICONS.check}
            onSubmit={verify.act}
            submit="Confirmar"
            busy={verify.busy}
            error={verify.error}
          >
            <NewPassword />
          </Form>
        </>
      )}
    </Page>
  );
}

/** Ask for a link to choose a new password. */
export function ForgotPassword() {
  const { api } = useServices();
  const forgot = useAction((form: FormData) =>
    ask(api.POST("/api/v1/auth/password/forgot", { body: { email: value(form, "email") } })),
  );
  return (
    <Page
      title="Nova palavra-passe"
      width="narrow"
      intro="Enviamos uma ligação para o teu e-mail. A palavra-passe do cofre é outra, e não muda."
    >
      {forgot.done ? (
        <Message tone="good">
          Se houver uma conta com esse endereço, a ligação já vai a caminho.
        </Message>
      ) : (
        <Form
          icon={ICONS.send}
          onSubmit={forgot.act}
          submit="Enviar ligação"
          busy={forgot.busy}
          error={forgot.error}
        >
          <Input label="E-mail" name="email" type="email" autoComplete="username" required />
        </Form>
      )}
    </Page>
  );
}

/** Choose a new password with the link of a mail. */
export function ResetPassword() {
  const { api } = useServices();
  const token = useLinkToken();
  const reset = useAction(async (form: FormData) =>
    ask(
      api.POST("/api/v1/auth/password/reset", {
        body: { token, password: await newPasswordOf(form) },
      }),
    ),
  );
  return (
    <Page title="Nova palavra-passe" width="narrow">
      {reset.done ? (
        <>
          <Message tone="good">
            A palavra-passe mudou. Os outros dispositivos têm de entrar outra vez.
          </Message>
          {TO_SIGN_IN}
        </>
      ) : (
        <Form
          icon={ICONS.save}
          onSubmit={reset.act}
          submit="Guardar"
          busy={reset.busy}
          error={reset.error}
        >
          <NewPassword />
        </Form>
      )}
    </Page>
  );
}
