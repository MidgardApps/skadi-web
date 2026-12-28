import { useQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useState, type ReactNode } from "react";

import { withContent, type OpenVault } from "../../vault/content.ts";
import { checkTeam, type TeamTrust } from "../../vault/share.ts";
import { useServices } from "../context.tsx";
import { Check } from "../parts/Form.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { useVault } from "./VaultProvider.tsx";

/** Read the key of a team and compare it with the accepted one. */
function useTeamTrust(open: OpenVault, teamId: string) {
  const { read } = useServices();
  const key = useQuery(read.teamKey(teamId));
  return useQuery({
    queryKey: ["trust", teamId, key.data?.version, key.data?.usable, open.content.trusted[teamId]],
    queryFn: () => checkTeam(open, teamId, key.data!),
    enabled: key.data !== undefined,
  });
}

/** The fingerprint of the team, and a question when it is not the known one. */
function TrustNotice({
  team,
  accepted,
  onAccept,
}: {
  team: TeamTrust;
  /** The fingerprint that the person confirmed. */
  accepted: string | null;
  onAccept: (print: string | null) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-soft">
        <KeyRound aria-hidden="true" className="size-4" />
        Impressão da chave da equipa:{" "}
        <code className="font-semibold text-ink">{team.fingerprint}</code>
      </p>
      {team.trust === "new" ? (
        <p className="text-xs text-soft">
          É a primeira vez que partilhas com esta equipa. Confirma este código com quem a
          administra, por exemplo ao telefone.
        </p>
      ) : null}
      {team.trust === "changed" ? (
        <Message tone="warn">
          <p className="font-semibold">A chave da equipa mudou desde a última partilha.</p>
          <p>
            É normal quando sai um administrador. Confirma o código novo com a equipa antes de
            continuares.
          </p>
          <Check
            label="Confirmei o código com a equipa"
            checked={accepted === team.fingerprint}
            onChange={(event) => onAccept(event.target.checked ? team.fingerprint : null)}
          />
        </Message>
      ) : null}
    </div>
  );
}

/** The key that data for a team is sealed to, once the person can trust it. */
export function useTrust(open: OpenVault, teamId: string) {
  const { change } = useVault();
  const query = useTeamTrust(open, teamId);
  // The tick belongs to one fingerprint. A key that changes again needs a new one.
  const [accepted, setAccepted] = useState<string | null>(null);
  const found = query.data ?? null;
  const team =
    found && (found.trust !== "changed" || accepted === found.fingerprint) ? found : null;

  /** Call after something was sealed. */
  const remember = async () => {
    if (team && team.trust !== "known") {
      await change((now) =>
        withContent(now, { trusted: { ...now.content.trusted, [teamId]: team.fingerprint } }),
      );
    }
  };

  /** Show some controls with the notice below, or why nothing can be sealed. */
  const around = (controls: ReactNode) => (
    <Loaded query={query}>
      {(shown) =>
        shown ? (
          <div className="space-y-3">
            {controls}
            <TrustNotice team={shown} accepted={accepted} onAccept={setAccepted} />
          </div>
        ) : (
          <Message tone="warn">
            A equipa ainda não tem uma chave para receber dados. Pede a quem a administra para a
            criar, na página da equipa.
          </Message>
        )
      }
    </Loaded>
  );
  return { team, remember, around };
}
