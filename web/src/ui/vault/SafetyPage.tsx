/** How the vault is kept and opened: the copy on the server, files, the password, and the passkey. */

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { userFingerprint } from "../../crypto/envelope.ts";
import {
  ownKeys,
  withContent,
  withPasskey,
  withPassphrase,
  type OpenVault,
} from "../../vault/content.ts";
import { vaultFile } from "../../vault/file.ts";
import { createPasskey, passkeyOf, passkeysExist } from "../../vault/passkey.ts";
import { useAction } from "../context.tsx";
import { download } from "../parts/download.ts";
import { Action, Check, Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Empty, Failure, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { useMe } from "../session.tsx";
import { Import, NewPassphrase, readPassphrase, VaultGate } from "./Gate.tsx";
import { Limits } from "./Limits.tsx";
import { useVault } from "./VaultProvider.tsx";

export function SafetyPage() {
  return (
    <>
      <NeedsVault text="Aqui escolhes onde ficam as cópias do cofre e como o abres.">
        <VaultGate>
          {(open) => (
            <>
              <ServerCopy />
              <Export open={open} />
              <Import replaces />
              <Password />
              <Passkey open={open} />
              <Identity open={open} />
            </>
          )}
        </VaultGate>
      </NeedsVault>
      <Limits />
    </>
  );
}

/** Show the content only when this device has a vault. The first page makes one, and no other page does. */
export function NeedsVault({ text, children }: { text: string; children: ReactNode }) {
  const { status } = useVault();
  return status === "none" || status === "elsewhere" ? (
    <Empty title="Ainda não tens um cofre neste dispositivo" icon={ICONS.lock}>
      <p>{text}</p>
      <Link to="/cofre" className={buttonClass()}>
        Criar ou trazer um cofre
      </Link>
    </Empty>
  ) : (
    children
  );
}

const LEAVE =
  "Apagar a cópia do servidor? Se perderes este dispositivo e não tiveres um ficheiro .vault, perdes o cofre.";

function ServerCopy() {
  const { change, stored } = useVault();
  const move = useAction((backup: boolean) => change((now) => withContent(now, {}), backup));
  const kept = stored?.backup ?? false;
  const choose = (backup: boolean) => {
    if (backup || window.confirm(LEAVE)) {
      move.act(backup);
    }
  };
  return (
    <Section
      title="Cópia no servidor"
      icon={ICONS.devices}
      intro="Serve para abrires o cofre noutro dispositivo, ou se o navegador apagar os dados."
    >
      <Failure text={move.error} />
      <Check
        label="Guardar uma cópia cifrada no servidor"
        checked={kept}
        disabled={move.busy}
        onChange={(event) => choose(event.target.checked)}
      />
      <div className="space-y-2 text-sm text-soft">
        <p>
          A cópia leva o cofre inteiro: os teus dados, a tua chave privada, as tuas autorizações, as
          pessoas que confirmaste e uma cópia do registo de acessos. Vai cifrada com uma chave
          aleatória, que a palavra-passe do cofre protege. As corridas e os resultados não estão no
          cofre.
        </p>
        <p>
          Se tirares o visto, a cópia sai logo do servidor. As cópias de segurança do serviço ainda
          a guardam, cifrada, até 35 dias.
        </p>
      </div>
      {kept ? null : (
        <Message tone="warn">
          O cofre só está neste dispositivo. Exporta um ficheiro, para não o perderes com ele.
        </Message>
      )}
    </Section>
  );
}

function Export({ open }: { open: OpenVault }) {
  return (
    <Section
      title="Exportar o cofre"
      icon={ICONS.download}
      intro="O ficheiro leva o cofre inteiro, cifrado. Só abre com a palavra-passe do cofre que tens agora."
    >
      <Action
        icon={ICONS.download}
        onClick={() => download(vaultFile(open.document), "skadi.vault")}
      >
        Exportar ficheiro .vault
      </Action>
    </Section>
  );
}

function Password() {
  const { change } = useVault();
  const passphrase = useAction(async (form: FormData) => {
    const next = readPassphrase(form);
    await change((now) => withPassphrase(now, next));
  });
  return (
    <Section
      title="Palavra-passe do cofre"
      icon={ICONS.password}
      intro="É outra, diferente da que usas para entrar. Protege os teus dados, e ninguém a consegue recuperar."
    >
      {passphrase.done ? <Message tone="good">A palavra-passe do cofre mudou.</Message> : null}
      <Form
        onSubmit={passphrase.act}
        submit="Mudar a palavra-passe do cofre"
        icon={ICONS.save}
        busy={passphrase.busy}
        error={passphrase.error}
        look="quiet"
      >
        <NewPassphrase />
      </Form>
    </Section>
  );
}

function Passkey({ open }: { open: OpenVault }) {
  const me = useMe();
  const { change } = useVault();
  const known = Boolean(passkeyOf(open.document));
  const passkey = useAction(async () => {
    const secret = await createPasskey(me);
    await change((now) => withPasskey(now, secret.credentialId, secret.prf));
  });
  return passkeysExist() ? (
    <Section
      title="Chave de acesso"
      icon={ICONS.finger}
      intro={
        known
          ? "Este cofre abre com uma chave de acesso e com a palavra-passe do cofre."
          : "Uma chave de acesso abre o cofre com a impressão digital, o rosto ou o PIN do dispositivo."
      }
    >
      <Failure text={passkey.error} />
      <Action icon={ICONS.finger} busy={passkey.busy} onClick={() => passkey.act()}>
        {known ? "Trocar a chave de acesso" : "Criar chave de acesso"}
      </Action>
    </Section>
  ) : null;
}

/** The fingerprint of the own key, which another admin compares before giving access. */
function Identity({ open }: { open: OpenVault }) {
  const print = useQuery({
    queryKey: [
      "own-print",
      open.document.user_id,
      open.content.public_key,
      open.content.kem_public_key,
    ],
    queryFn: () => userFingerprint(open.document.user_id, ownKeys(open)),
  });
  return (
    <Section
      title="A tua impressão"
      icon={ICONS.people}
      intro="Se és administrador, outro administrador pede-te este código antes de te dar a chave da equipa. Dita-o ao telefone ou em pessoa."
    >
      <p className="font-mono text-lg font-semibold tracking-wide text-ink">{print.data ?? "…"}</p>
    </Section>
  );
}
