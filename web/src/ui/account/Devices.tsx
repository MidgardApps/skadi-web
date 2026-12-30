import { useQuery } from "@tanstack/react-query";

import { ask } from "../../api/client.ts";
import { formatMoment } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";

/** Where the account is signed in, with a way to end each session. */
export function Devices() {
  const { api, read } = useServices();
  const query = useQuery(read.sessions());
  const close = useAction((id: string) =>
    ask(api.DELETE("/api/v1/auth/sessions/{session_id}", { params: { path: { session_id: id } } })),
  );
  return (
    <Section
      title="Dispositivos com sessão aberta"
      icon={ICONS.devices}
      intro="Não conheces um deles? Termina a sessão e muda a palavra-passe."
    >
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
                  <Action
                    icon={ICONS.leave}
                    busy={close.busy}
                    onClick={() => close.act(session.id)}
                  >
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
