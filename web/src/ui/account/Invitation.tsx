import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { newPasswordOf } from "../../leaked.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { useLinkToken } from "./MailLinks.tsx";
import { useLogout, useSignedOut } from "./signOut.ts";
import { Alias, aliasOf, NewPassword } from "./SignUp.tsx";

/** Join a team with the link of an invitation, with or without an account. */
export function Invitation() {
  const { api, read } = useServices();
  const token = useLinkToken();
  const preview = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => ask(api.POST("/api/v1/invitations/preview", { body: { token } })),
  });
  const me = useQuery(read.me());
  return (
    <Page title="Convite" width="narrow">
      <Loaded query={preview}>
        {(invitation) => (
          <>
            <Message>
              <p>
                A equipa <strong>{invitation.team}</strong> convidou {invitation.email} para{" "}
                {invitation.role === "admin" ? "administrar a equipa" : "participar como atleta"}.
              </p>
            </Message>
            <Loaded query={me}>
              {(account) =>
                account ? (
                  <Accept token={token} email={account.email} invited={invitation.email} />
                ) : (
                  <Register token={token} invitation={invitation} />
                )
              }
            </Loaded>
          </>
        )}
      </Loaded>
    </Page>
  );
}

function Accept({ token, email, invited }: { token: string; email: string; invited: string }) {
  return email.toLowerCase() === invited.toLowerCase() ? (
    <Join token={token} email={email} />
  ) : (
    <OtherAccount email={email} invited={invited} />
  );
}

/** The invitation is for another address, which this account cannot use. */
function OtherAccount({ email, invited }: { email: string; invited: string }) {
  const change = useAction(useLogout(), useSignedOut());
  return (
    <div className="space-y-3">
      <Message tone="warn">
        Entraste como {email}, mas o convite é para {invited}.
      </Message>
      <Failure text={change.error} />
      <Action icon={ICONS.again} look="main" busy={change.busy} onClick={() => change.act()}>
        Mudar de conta
      </Action>
    </div>
  );
}

function Join({ token, email }: { token: string; email: string }) {
  const { api } = useServices();
  const navigate = useNavigate();
  const accept = useAction(
    () => ask(api.POST("/api/v1/invitations/accept", { body: { token } })),
    (team) => void navigate(`/equipas/${team.id}`),
  );
  return (
    <div className="space-y-3">
      <p className="text-sm text-soft">Entraste como {email}.</p>
      <Failure text={accept.error} />
      <Action icon={ICONS.check} look="main" busy={accept.busy} onClick={() => accept.act()}>
        Aceitar convite
      </Action>
    </div>
  );
}

function Register({
  token,
  invitation,
}: {
  token: string;
  invitation: Schemas["InvitationPreview"];
}) {
  const { api } = useServices();
  const here = `/convite#${token}`;
  const register = useAction(async (form: FormData) =>
    ask(
      api.POST("/api/v1/invitations/register", {
        body: { token, alias: aliasOf(form), password: await newPasswordOf(form) },
      }),
    ),
  );
  if (register.done) {
    return (
      <>
        <Message tone="good">
          A tua conta está pronta e já fazes parte da equipa {invitation.team}.
        </Message>
        <Link to="/entrar" className={buttonClass()}>
          Entrar
        </Link>
      </>
    );
  }
  return (
    <>
      <Form
        icon={ICONS.join}
        onSubmit={register.act}
        submit="Criar conta e aceitar"
        busy={register.busy}
        error={register.error}
      >
        <Alias />
        <NewPassword />
      </Form>
      <Link to={`/entrar?from=${encodeURIComponent(here)}`} className={buttonClass("link")}>
        Já tenho conta
      </Link>
    </>
  );
}
