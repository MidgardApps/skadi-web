import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay } from "../../format.ts";
import { count } from "../../labels.ts";
import { useProve } from "../account/Proof.tsx";
import { aliasOf } from "../account/SignUp.tsx";
import { useAction, useServices } from "../context.tsx";
import { Action, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded, Message } from "../parts/States.tsx";
import { ProofForm } from "./ProofForm.tsx";

type Account = Schemas["AccountView"];

/** Every account, and what an app admin can do about it. */
export function AccountsPage() {
  return (
    <>
      <Invite />
      <Accounts />
    </>
  );
}

function Invite() {
  const { api } = useServices();
  const [open, setOpen] = useState(false);
  const prove = useProve();
  const invite = useAction(
    async (form: FormData) =>
      ask(
        api.POST("/api/v1/admin/accounts", {
          body: { ...(await prove(form)), email: value(form, "email"), alias: aliasOf(form) },
        }),
      ),
    () => setOpen(false),
  );
  return (
    <Section
      title="Convidar alguém"
      icon={ICONS.join}
      intro="Para quem vai criar uma equipa. Os atletas são convidados pela equipa deles."
      actions={
        open ? null : (
          <Action icon={ICONS.add} onClick={() => setOpen(true)}>
            Convidar
          </Action>
        )
      }
    >
      {invite.done && !open ? <Message tone="good">O convite já vai a caminho.</Message> : null}
      {open ? (
        <ProofForm
          action={invite}
          submit="Enviar convite"
          icon={ICONS.send}
          onCancel={() => setOpen(false)}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="E-mail" name="email" type="email" required />
            <Input label="Nome (opcional)" name="alias" maxLength={60} />
          </div>
        </ProofForm>
      ) : null}
    </Section>
  );
}

function Accounts() {
  const { read } = useServices();
  const [words, setWords] = useState("");
  const query = useQuery(read.accounts(useDeferredValue(words.trim())));
  return (
    <Section title="Contas" icon={ICONS.team}>
      <Input
        label="Procurar por nome ou e-mail"
        icon={ICONS.search}
        type="search"
        maxLength={100}
        value={words}
        onChange={(event) => setWords(event.target.value)}
      />
      <Loaded query={query}>
        {({ accounts, total }) =>
          accounts.length > 0 ? (
            <>
              <p className="text-sm text-soft">
                {count(total, "conta", "contas")}
                {total > accounts.length ? `. Aqui estão as primeiras ${accounts.length}.` : ""}
              </p>
              <ul className="divide-y divide-line">
                {accounts.map((account) => (
                  <Row key={account.id} account={account} />
                ))}
              </ul>
            </>
          ) : (
            <Empty title="Nenhuma conta com este texto" icon={ICONS.search} />
          )
        }
      </Loaded>
    </Section>
  );
}

function Badges({ account }: { account: Account }) {
  return (
    <>
      {account.state === "blocked" ? (
        <Badge tone="bad" icon={ICONS.lock}>
          Bloqueada
        </Badge>
      ) : null}
      {account.state === "unconfirmed" ? <Badge tone="warn">Por confirmar</Badge> : null}
      {account.app_admin ? (
        <Badge tone="info" icon={ICONS.admin}>
          Administra a aplicação
        </Badge>
      ) : null}
      {account.second_factor ? <Badge icon={ICONS.factor}>Segundo fator</Badge> : null}
      {account.may_create_teams ? <Badge icon={ICONS.team}>Pode criar equipas</Badge> : null}
    </>
  );
}

function Row({ account }: { account: Account }) {
  const seen = account.last_seen_at;
  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="space-y-1">
        <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
          {account.alias}
          <Badges account={account} />
        </p>
        <p className="break-all text-ink">{account.email}</p>
        <p className="text-xs text-soft">
          Desde {formatDay(account.created_at)}
          {seen ? `. Usada pela última vez a ${formatDay(seen)}` : ". Sem sessões abertas"}
        </p>
      </div>
      {account.app_admin ? null : <Changes account={account} />}
    </li>
  );
}

type Change = "block" | "teams";

/** What to do with an account. A block and a permission need the password again. */
function Changes({ account }: { account: Account }) {
  const [change, setChange] = useState<Change | null>(null);
  return change ? (
    <Confirm account={account} change={change} onEnd={() => setChange(null)} />
  ) : (
    <Choices account={account} onChoose={setChange} />
  );
}

function Choices({ account, onChoose }: { account: Account; onChoose: (change: Change) => void }) {
  const { api } = useServices();
  const { alias, email } = account;
  const blocked = account.state === "blocked";
  const link = useAction(() =>
    ask(
      api.POST("/api/v1/admin/accounts/{user_id}/password-link", {
        params: { path: { user_id: account.id } },
      }),
    ),
  );
  const teams = account.may_create_teams ? "Não deixar" : "Deixar";
  return (
    <div className="space-y-2">
      {link.done ? <Message tone="good">A ligação já vai a caminho de {email}.</Message> : null}
      <Failure text={link.error} />
      <div className="flex flex-wrap gap-2">
        {blocked ? null : (
          <Action
            icon={ICONS.password}
            busy={link.busy}
            confirm={`Enviar a ${email} uma ligação para escolher outra palavra-passe?`}
            onClick={() => link.act()}
            label={`Nova palavra-passe: enviar uma ligação a ${alias}`}
          >
            Nova palavra-passe
          </Action>
        )}
        <Action
          icon={ICONS.team}
          onClick={() => onChoose("teams")}
          label={`${teams} criar equipas: ${alias}`}
        >
          {teams} criar equipas
        </Action>
        <BlockButton blocked={blocked} alias={alias} onClick={() => onChoose("block")} />
      </div>
    </div>
  );
}

function BlockButton({
  blocked,
  alias,
  onClick,
}: {
  blocked: boolean;
  alias: string;
  onClick: () => void;
}) {
  return blocked ? (
    <Action icon={ICONS.unlock} onClick={onClick} label={`Desbloquear ${alias}`}>
      Desbloquear
    </Action>
  ) : (
    <Action icon={ICONS.lock} look="danger" onClick={onClick} label={`Bloquear ${alias}`}>
      Bloquear
    </Action>
  );
}

/** What a change does, in words. */
function wording(account: Account, change: Change): { submit: string; text: string } {
  if (change === "teams") {
    return account.may_create_teams
      ? { submit: "Não deixar", text: "Deixa de poder criar equipas. As que já tem ficam." }
      : { submit: "Deixar", text: "Passa a poder criar equipas." };
  }
  return account.state === "blocked"
    ? { submit: "Desbloquear", text: "Volta a poder entrar." }
    : {
        submit: "Bloquear",
        text: "Sai de todos os dispositivos e não entra mais. Nada é apagado.",
      };
}

function Confirm({
  account,
  change,
  onEnd,
}: {
  account: Account;
  change: Change;
  onEnd: () => void;
}) {
  const { api } = useServices();
  const { submit, text } = wording(account, change);
  const blocks = change === "block" && account.state !== "blocked";
  const params = { path: { user_id: account.id } };
  const prove = useProve();
  const save = useAction(async (form: FormData) => {
    const body = await prove(form);
    if (change === "teams") {
      const allowed = !account.may_create_teams;
      return ask(
        api.PUT("/api/v1/admin/accounts/{user_id}/teams", { params, body: { ...body, allowed } }),
      );
    }
    return blocks
      ? ask(api.POST("/api/v1/admin/accounts/{user_id}/block", { params, body }))
      : ask(api.POST("/api/v1/admin/accounts/{user_id}/unblock", { params, body }));
  }, onEnd);
  return (
    <div className="space-y-3 rounded-lg bg-muted p-3">
      <p className="text-ink">
        <strong>{account.alias}:</strong> {text}
      </p>
      <ProofForm
        action={save}
        submit={submit}
        icon={ICONS.check}
        look={blocks ? "danger" : "main"}
        onCancel={onEnd}
      />
    </div>
  );
}
