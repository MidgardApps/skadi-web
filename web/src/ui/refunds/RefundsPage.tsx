import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { toBase64 } from "../../crypto/bytes.ts";
import type { Account, Receipt } from "../../crypto/refund.ts";
import { formatCents, formatDay } from "../../format.ts";
import { formatIban } from "../../iban.ts";
import { refundState, refundTone } from "../../labels.ts";
import type { OpenVault } from "../../vault/content.ts";
import { readAccount } from "../../vault/refund.ts";
import { useAction, useServices } from "../context.tsx";
import { download } from "../parts/download.ts";
import { Action, Form, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Facts, Page } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { PANEL } from "../parts/styles.ts";
import { useYear, YearSwitch } from "../parts/Year.tsx";
import { useTeam } from "../session.tsx";
import { VaultGate } from "../vault/Gate.tsx";

type Refund = Schemas["RefundView"];
type Decision = Schemas["Decision"];

/** What athletes ask the team to pay back. */
export function RefundsPage() {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.refunds(team.id, useYear()));
  return (
    <Page
      title="Reembolsos"
      intro="Os pedidos abertos, e os que fecharam no ano. Abrir os dados da conta fica no registo do atleta."
      actions={<YearSwitch />}
    >
      <Loaded query={query}>
        {(rows) =>
          rows.length > 0 ? (
            <ul className="space-y-3">
              {rows.map((row) => (
                <Request key={row.id} refund={row} />
              ))}
            </ul>
          ) : (
            <Empty icon={ICONS.refund} title="Sem pedidos de reembolso" />
          )
        }
      </Loaded>
    </Page>
  );
}

function Request({ refund }: { refund: Refund }) {
  const [looking, setLooking] = useState(false);
  return (
    <li
      aria-label={`${refund.alias}, ${refund.race_name}`}
      className={`${PANEL} space-y-3 p-4 text-sm`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 font-semibold text-ink">
          {refund.alias}
          <span className="block font-normal text-soft">
            <Link to={`/equipas/${refund.team_id}/provas/${refund.race_id}`} className="underline">
              {refund.race_name}
            </Link>{" "}
            · {formatDay(refund.created_at)}
          </span>
        </p>
        <p className="flex items-center gap-2 font-semibold text-ink tabular-nums">
          {formatCents(refund.amount_cents)}
          <Badge tone={refundTone(refund.state)}>{refundState(refund.state)}</Badge>
        </p>
      </div>
      {refund.reason ? <p className="text-soft">Motivo: {refund.reason}</p> : null}
      <Documents refund={refund} looking={looking} onLook={setLooking} />
      {refund.closed_at === null ? <Decide refund={refund} /> : null}
    </li>
  );
}

function Documents({
  refund,
  looking,
  onLook,
}: {
  refund: Refund;
  looking: boolean;
  onLook: (next: boolean) => void;
}) {
  if (refund.fields.length === 0) {
    return refund.closed_at === null ? (
      <p className="text-soft">O atleta tem de voltar a enviar os dados da conta.</p>
    ) : null;
  }
  if (!looking) {
    return (
      <Action
        icon={ICONS.visible}
        label={`Ver dados da conta de ${refund.alias}`}
        onClick={() => onLook(true)}
      >
        Ver dados da conta
      </Action>
    );
  }
  return (
    <VaultGate>
      {(open) => <Opener refund={refund} open={open} onClose={() => onLook(false)} />}
    </VaultGate>
  );
}

function Opener({
  refund,
  open,
  onClose,
}: {
  refund: Refund;
  open: OpenVault;
  onClose: () => void;
}) {
  const { api } = useServices();
  const [account, setAccount] = useState<Account | null>(null);
  const read = useAction(() => readAccount(api, open, refund), setAccount);
  return (
    <div className="space-y-3 rounded-lg bg-strong p-3">
      <Failure text={read.error} />
      {account ? (
        <>
          <Facts
            rows={[
              ["Titular", account.holder],
              ["IBAN", <span className="select-all">{formatIban(account.iban)}</span>],
              ["Valor", formatCents(refund.amount_cents)],
            ]}
          />
          {account.receipt ? <ShownReceipt receipt={account.receipt} /> : null}
        </>
      ) : (
        <Action icon={ICONS.unlock} look="main" busy={read.busy} onClick={() => read.act()}>
          Abrir
        </Action>
      )}
      <Action icon={ICONS.lock} onClick={onClose}>
        Fechar dados
      </Action>
    </div>
  );
}

const ENDINGS = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "application/pdf": "pdf",
} as const;

function address({ type, file }: Receipt): string {
  // The address of a picture needs the alphabet of plain base64.
  return `data:${type};base64,${toBase64(file).replaceAll("-", "+").replaceAll("_", "/")}`;
}

function ShownReceipt({ receipt }: { receipt: Receipt }) {
  const { type, file } = receipt;
  return (
    <div className="space-y-2">
      {type === "application/pdf" ? null : (
        <img src={address(receipt)} alt="Recibo" className="max-h-96 rounded-lg" />
      )}
      <Action
        icon={ICONS.download}
        confirm="O recibo guardado não fica cifrado. Continuar?"
        onClick={() => download(new Blob([file], { type }), `recibo.${ENDINGS[type]}`)}
      >
        Guardar recibo
      </Action>
    </div>
  );
}

function Decide({ refund }: { refund: Refund }) {
  const { api } = useServices();
  const [refusing, setRefusing] = useState(false);
  const decide = useAction((body: Decision) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/refunds/{refund_id}/state", {
        params: { path: { team_id: refund.team_id, refund_id: refund.id } },
        body,
      }),
    ),
  );
  if (refusing) {
    return (
      <Form
        onSubmit={(form) => decide.act({ state: "refused", reason: value(form, "reason") })}
        submit="Recusar pedido"
        busy={decide.busy}
        error={decide.error}
        look="danger"
        extra={<Action onClick={() => setRefusing(false)}>Cancelar</Action>}
      >
        <Input
          label="Motivo"
          name="reason"
          help="O atleta lê este texto."
          maxLength={120}
          required
        />
      </Form>
    );
  }
  const approved = refund.state === "approved";
  return (
    <div className="space-y-2">
      <Failure text={decide.error} />
      <div className="flex flex-wrap gap-2">
        {approved ? (
          <Action
            icon={ICONS.check}
            look="main"
            busy={decide.busy}
            confirm={`Já transferiste ${formatCents(refund.amount_cents)} para ${refund.alias}?`}
            onClick={() => decide.act({ state: "paid" })}
          >
            Marcar como pago
          </Action>
        ) : (
          <Action
            icon={ICONS.check}
            look="main"
            busy={decide.busy}
            onClick={() => decide.act({ state: "approved" })}
          >
            Aprovar
          </Action>
        )}
        <Action onClick={() => setRefusing(true)}>Recusar</Action>
      </div>
    </div>
  );
}
