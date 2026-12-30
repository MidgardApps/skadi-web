import { useState } from "react";
import { Link } from "react-router";

import type { KeyOwner } from "../../crypto/envelope.ts";
import type { FieldName } from "../../crypto/vault.ts";
import type { OpenVault } from "../../vault/content.ts";
import { fieldLabel, FIELDS, filled } from "../../vault/fields.ts";
import { share, type Target } from "../../vault/share.ts";
import { useServices } from "../context.tsx";
import { Check } from "../parts/Form.tsx";
import { useTrust } from "./Trust.tsx";

/** Choose the fields to share. Fields without a value cannot be chosen. */
function FieldChoice({
  open,
  wanted,
  chosen,
  onChange,
}: {
  open: OpenVault;
  wanted: readonly FieldName[];
  chosen: ReadonlySet<FieldName>;
  onChange: (next: Set<FieldName>) => void;
}) {
  const known = new Set(filled(open.content.profile));
  const missing = wanted.filter((name) => !known.has(name));
  const toggle = (name: FieldName) => {
    const next = new Set(chosen);
    if (!next.delete(name)) {
      next.add(name);
    }
    onChange(next);
  };
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">O que queres partilhar</legend>
      <div className="grid sm:grid-cols-2">
        {FIELDS.filter(({ name }) => known.has(name)).map(({ name, label }) => (
          <Check
            key={name}
            label={label}
            checked={chosen.has(name)}
            onChange={() => toggle(name)}
          />
        ))}
      </div>
      {missing.length > 0 ? (
        <p className="text-sm text-soft">
          Falta no teu cofre: {missing.map(fieldLabel).join(", ")}.{" "}
          <Link to="/cofre" className="font-semibold text-link underline">
            Preencher
          </Link>
        </p>
      ) : null}
    </fieldset>
  );
}

/** The choices before sharing, and the way to share. */
export function useShare(open: OpenVault, owner: KeyOwner, wanted: readonly FieldName[]) {
  const { api } = useServices();
  const { trusted, remember, around } = useTrust(open, owner);
  const known = new Set(filled(open.content.profile));
  const [chosen, setChosen] = useState(() => new Set(wanted.filter((name) => known.has(name))));
  const ready = trusted !== null && chosen.size > 0;

  const send = async (target: Omit<Target, "fields">) => {
    if (!trusted || !ready) {
      throw new Error("Escolhe pelo menos um campo e confirma a chave.");
    }
    await share(api, open, trusted, { ...target, fields: [...chosen] });
    await remember();
  };

  const form = around(
    <FieldChoice open={open} wanted={wanted} chosen={chosen} onChange={setChosen} />,
  );
  return { form, ready, send };
}
