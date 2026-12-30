/** The recovery codes of an account. They are on the screen once. */

import { CopyButton, CopyState, useCopy } from "../parts/CopyButton.tsx";
import { download } from "../parts/download.ts";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Message } from "../parts/States.tsx";

export function RecoveryCodes({ codes, onKept }: { codes: readonly string[]; onKept: () => void }) {
  const text = `${codes.join("\n")}\n`;
  const copy = useCopy(text);
  return (
    <div className="space-y-4">
      <Message tone="warn">
        <p className="font-semibold">Guarda estes códigos de recuperação agora.</p>
        <p>
          Só aparecem aqui uma vez. Sem o telemóvel ou a chave de acesso, cada um serve para entrar
          uma vez. Guarda-os noutro sítio, por exemplo em papel.
        </p>
      </Message>
      <ul
        aria-label="Códigos de recuperação"
        className="grid gap-x-6 gap-y-1 font-mono text-sm text-ink sm:grid-cols-2"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <CopyButton copy={copy} />
        <Action
          icon={ICONS.download}
          onClick={() =>
            download(new Blob([text], { type: "text/plain" }), "skadi-codigos-de-recuperacao.txt")
          }
        >
          Guardar num ficheiro
        </Action>
        <Action icon={ICONS.check} look="main" onClick={onKept}>
          Já os guardei
        </Action>
      </div>
      <CopyState copy={copy} done="Os códigos estão copiados." />
    </div>
  );
}
