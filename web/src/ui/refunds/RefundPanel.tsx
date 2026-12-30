import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatCents, formatMoment } from "../../format.ts";
import { refundState, refundTone } from "../../labels.ts";
import { askRefund, sendAgain } from "../../vault/refund.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Input, numeric } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { VaultGate } from "../vault/Gate.tsx";
import { AccountForm } from "./AccountForm.tsx";

type Refund = Schemas["RefundView"];
type Enrollment = Schemas["EnrollmentView"];

const RUNS = new Set(["approved", "enrolled", "confirmed"]);
const OWED = new Set(["pending", "paid_by_athlete"]);

/** Tell whether the team still owes something for a sign-up. */
function isOwed(mine: Enrollment | null): mine is Enrollment {
  return mine !== null && RUNS.has(mine.status) && OWED.has(mine.payment);
}

/** Ask the team for the price of a sign-up, and see what became of it. */
export function RefundPanel({ raceId, mine }: { raceId: string; mine: Enrollment | null }) {
  const { read } = useServices();
  const { id } = useTeam();
  const every = useQuery(read.ownRefunds()).data;
  if (!every) {
    return null;
  }
  const own = every.filter((row) => row.team_id === id && row.race_id === raceId);
  const canAsk = isOwed(mine) && own.every((row) => row.state === "refused");
  return canAsk || own.length > 0 ? (
    <Section icon={ICONS.refund} title="Reembolso">
      {own.length > 0 ? (
        <ul className="divide-y divide-line">
          {own.map((row) => (
            <Own key={row.id} refund={row} />
          ))}
        </ul>
      ) : null}
      {canAsk ? <AskPanel raceId={raceId} mine={mine} /> : null}
    </Section>
  ) : null;
}

/** Return the amount as an input shows it. */
const typed = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

function AskPanel({ raceId, mine }: { raceId: string; mine: Enrollment }) {
  const { api } = useServices();
  const { id } = useTeam();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-soft">
          Pagaste a inscrição? Pede à equipa a parte que ela suporta.
        </p>
        <Action icon={ICONS.refund} onClick={() => setAsking(true)}>
          Pedir reembolso
        </Action>
      </div>
    );
  }
  return (
    <VaultGate>
      {(open) => (
        <AccountForm
          open={open}
          submit="Enviar pedido"
          onDone={() => setAsking(false)}
          send={async (team, account, form) => {
            const amountCents = Math.round((numeric(form, "amount") ?? 0) * 100);
            if (amountCents < 1) {
              throw new Error("Escreve o valor, como 18,50.");
            }
            await askRefund(api, open, team, { teamId: id, raceId, amountCents, account });
          }}
        >
          <Input
            label="Valor em euros"
            name="amount"
            inputMode="decimal"
            defaultValue={mine.team_share_cents ? typed(mine.team_share_cents) : ""}
            maxLength={9}
            required
          />
        </AccountForm>
      )}
    </VaultGate>
  );
}

function Own({ refund }: { refund: Refund }) {
  const { api } = useServices();
  const back = useAction(() =>
    ask(
      api.DELETE("/api/v1/me/refunds/{refund_id}", { params: { path: { refund_id: refund.id } } }),
    ),
  );
  const open = refund.closed_at === null;
  return (
    <li className="space-y-2 py-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 font-medium text-ink tabular-nums">
        {formatCents(refund.amount_cents)}
        <Badge tone={refundTone(refund.state)}>{refundState(refund.state)}</Badge>
      </p>
      {refund.reason ? <p className="text-ink">Motivo: {refund.reason}</p> : null}
      {refund.document_until ? (
        <p className="text-xs text-soft">
          Os dados da conta são apagados até {formatMoment(refund.document_until)}.
        </p>
      ) : null}
      {open && refund.fields.length === 0 ? <Again refund={refund} /> : null}
      <Failure text={back.error} />
      {open ? (
        <Action
          icon={ICONS.remove}
          look="link"
          busy={back.busy}
          confirm="Retirar este pedido? Os dados da conta são apagados."
          onClick={() => back.act()}
        >
          Retirar pedido
        </Action>
      ) : null}
    </li>
  );
}

function Again({ refund }: { refund: Refund }) {
  const { api } = useServices();
  const [sending, setSending] = useState(false);
  return sending ? (
    <VaultGate>
      {(open) => (
        <AccountForm
          open={open}
          submit="Enviar dados"
          onDone={() => setSending(false)}
          send={(team, account) => sendAgain(api, team, refund, account)}
        />
      )}
    </VaultGate>
  ) : (
    <Message tone="warn">
      <p>
        A equipa já não consegue abrir os dados da conta, porque a chave dela mudou ou o prazo
        acabou.
      </p>
      <Action icon={ICONS.again} onClick={() => setSending(true)}>
        Voltar a enviar
      </Action>
    </Message>
  );
}
