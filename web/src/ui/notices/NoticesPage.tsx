import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { formatMoment } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Page } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { PANEL } from "../parts/styles.ts";
import { Channels } from "./Channels.tsx";

/** What happened, and how to hear about it. */
export function NoticesPage() {
  const { api, read } = useServices();
  const query = useQuery(read.notices());
  const seen = useAction((until: string) =>
    ask(api.POST("/api/v1/me/notices/read", { body: { until } })),
  );
  const newest = query.data?.items[0]?.created_at;
  return (
    <Page
      title="Avisos"
      actions={
        query.data?.unread && newest ? (
          <Action icon={ICONS.check} busy={seen.busy} onClick={() => seen.act(newest)}>
            Marcar tudo como lido
          </Action>
        ) : null
      }
    >
      <Failure text={seen.error} />
      <Loaded query={query}>
        {({ items }) =>
          items.length > 0 ? (
            <ul className="space-y-2">
              {items.map((item) => (
                <Notice key={item.id} notice={item} />
              ))}
            </ul>
          ) : (
            <Empty icon={ICONS.notice} title="Sem avisos" />
          )
        }
      </Loaded>
      <Channels />
    </Page>
  );
}

/** Return the page where somebody can act on a notice. */
function placeOf({ kind, team_id, race_id }: Schemas["NoticeView"]): string {
  if (kind === "data_requested" || kind === "share_again") {
    return "/cofre/partilhas";
  }
  return kind === "refund_requested"
    ? `/equipas/${team_id}/gerir/reembolsos`
    : `/equipas/${team_id}/provas/${race_id}`;
}

function Notice({ notice }: { notice: Schemas["NoticeView"] }) {
  return (
    <li>
      <Link to={placeOf(notice)} className={`${PANEL} block space-y-1 p-4 text-sm hover:bg-strong`}>
        <span className={`block text-ink ${notice.read ? "" : "font-semibold"}`}>
          {notice.text}
        </span>
        <span className="flex items-center gap-2 text-xs text-soft">
          {formatMoment(notice.created_at)}
          {notice.read ? null : <Badge tone="info">Novo</Badge>}
        </span>
      </Link>
    </li>
  );
}
