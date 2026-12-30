/** Send an invitation, into the team or into one of its sections. */

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { useTeam } from "../session.tsx";

type Body = Schemas["InvitationBody"];

export function useInvite(done?: () => void) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id } };
  return useAction(
    (body: Body) => ask(api.POST("/api/v1/teams/{team_id}/invitations", { params, body })),
    done,
  );
}

/** The body that sends an invitation again. */
export function sameInvitation(row: Schemas["InvitationView"]): Body {
  return {
    email: row.email,
    role: row.role as Schemas["Role"],
    ...(row.section_id
      ? { section_id: row.section_id, section_role: row.section_role as Schemas["Role"] }
      : {}),
  };
}

/** What happened to the mail of an invitation. A state that this version does not know says the least. */
export function mailState({ state, expires_at }: { state: string; expires_at: string }): string {
  const day = formatDay(expires_at);
  const texts: Record<string, string> = {
    sending: "O e-mail ainda não saiu.",
    sent: `E-mail enviado, válido até ${day}.`,
    failed: "O e-mail falhou. Confirma o endereço e envia de novo.",
    expired: `Expirou a ${day}.`,
  };
  return texts[state] ?? `Válido até ${day}.`;
}
