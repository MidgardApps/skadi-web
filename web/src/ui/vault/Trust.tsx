import { useQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { KeyOwner } from "../../crypto/envelope.ts";
import type { OpenVault } from "../../vault/content.ts";
import { readKey, type KeyTrust } from "../../vault/share.ts";
import { ownerName, readView } from "../../vault/teamKey.ts";
import { acceptedPrint, rememberKey } from "../../vault/trust.ts";
import { useServices } from "../context.tsx";
import { Check } from "../parts/Form.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { useVault } from "./VaultProvider.tsx";

/** Read the key of a team or a section, and compare it with the accepted one. */
function useKeyTrust(open: OpenVault, owner: KeyOwner) {
  const { api } = useServices();
  return useQuery({
    queryKey: ["trust", owner, acceptedPrint(open.content, owner)],
    queryFn: async () => readKey(open, owner, await readView(api, owner)),
  });
}

/** The fingerprint of the key and who holds it, and a question when it is not the known one. */
function TrustNotice({
  found,
  accepted,
  onAccept,
}: {
  found: KeyTrust;
  /** The fingerprint that the person confirmed. */
  accepted: string | null;
  onAccept: (print: string | null) => void;
}) {
  const name = ownerName(found.owner);
  return (
    <div className="space-y-2">
      <p className="text-sm text-ink">
        Quem pode abrir: <strong className="font-semibold">{found.holders.join(", ")}</strong>.
      </p>
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-soft">
        <KeyRound aria-hidden="true" className="size-4" />
        Impressão da chave {name}:{" "}
        <code className="font-semibold text-ink">{found.fingerprint}</code>
      </p>
      {found.trust === "new" ? (
        <p className="text-xs text-soft">
          É a primeira vez que partilhas com a chave {name}. Confirma este código com quem a
          administra, por exemplo ao telefone.
        </p>
      ) : null}
      {found.trust === "changed" ? (
        <Message tone="warn">
          <p className="font-semibold">A chave {name} mudou desde a última partilha.</p>
          <p>
            É normal quando sai um administrador. Confirma o código novo com a equipa antes de
            continuares.
          </p>
          <Check
            label="Confirmei o código com a equipa"
            checked={accepted === found.fingerprint}
            onChange={(event) => onAccept(event.target.checked ? found.fingerprint : null)}
          />
        </Message>
      ) : null}
    </div>
  );
}

/** The key that data is sealed to, once the person can trust it. */
export function useTrust(open: OpenVault, owner: KeyOwner) {
  const { change } = useVault();
  const query = useKeyTrust(open, owner);
  // The tick belongs to one fingerprint. A key that changes again needs a new one.
  const [accepted, setAccepted] = useState<string | null>(null);
  const found = query.data ?? null;
  const trusted =
    found && (found.trust !== "changed" || accepted === found.fingerprint) ? found : null;

  /** Call after something was sealed. */
  const remember = async () => {
    if (trusted && trusted.trust !== "known") {
      await change(rememberKey(trusted.owner, trusted));
    }
  };

  /** Show some controls with the notice below, or why nothing can be sealed. */
  const around = (controls: ReactNode) => (
    <Loaded query={query}>
      {(shown) =>
        shown ? (
          <div className="space-y-3">
            {controls}
            <TrustNotice found={shown} accepted={accepted} onAccept={setAccepted} />
          </div>
        ) : (
          <Message tone="warn">
            {owner.sectionId === null
              ? "A equipa ainda não tem uma chave para receber dados. Pede a quem a administra para a criar, nas definições."
              : "A secção está sem chave para receber dados. Pede a quem a administra para criar uma nova, na página da secção."}
          </Message>
        )
      }
    </Loaded>
  );
  return { trusted, remember, around };
}
