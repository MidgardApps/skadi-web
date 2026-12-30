/** What comes before an open vault: create it, bring it to this device, or unlock it. */

import { useState, type ReactNode } from "react";

import { MIN_PASSPHRASE } from "../../crypto/vault.ts";
import { after, createVault, openWithPassphrase, type OpenVault } from "../../vault/content.ts";
import { readVaultFile } from "../../vault/file.ts";
import { passkeyOf, passkeysExist } from "../../vault/passkey.ts";
import { useAction } from "../context.tsx";
import { Choices } from "../parts/Choices.tsx";
import { FilePicker } from "../parts/FilePicker.tsx";
import { Action, Check, Form, Input } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Failure, Loading, Message } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import { useVault } from "./VaultProvider.tsx";

/** Show the content only with an open vault. */
export function VaultGate({ children }: { children: (open: OpenVault) => ReactNode }) {
  const vault = useVault();
  if (vault.open) {
    return <>{children(vault.open)}</>;
  }
  if (vault.status === "loading") {
    return <Loading />;
  }
  if (vault.status === "locked") {
    return <Unlock />;
  }
  return <Start elsewhere={vault.status === "elsewhere"} />;
}

type Way = "new" | "file";

const WAYS = [
  { value: "new", label: "Criar um cofre", icon: ICONS.add },
  { value: "file", label: "Já tenho um cofre", icon: ICONS.upload },
] as const;

/** No vault on this device: make one, or bring one. */
function Start({ elsewhere }: { elsewhere: boolean }) {
  const [way, setWay] = useState<Way>(elsewhere ? "file" : "new");
  return (
    <>
      {elsewhere ? (
        <Message tone="warn">
          <p className="font-semibold">O teu cofre está noutro dispositivo.</p>
          <p>
            Não guardaste uma cópia no servidor. Traz o ficheiro .vault desse dispositivo, ou cria
            um cofre novo e volta a preencher os dados.
          </p>
        </Message>
      ) : null}
      <Choices label="Começar" options={WAYS} value={way} onChange={setWay} />
      {way === "new" ? <Create /> : <Import />}
    </>
  );
}

function Unlock() {
  const vault = useVault();
  const unlock = useAction((form: FormData) => vault.unlock(String(form.get("passphrase"))));
  const passkey = useAction(() => vault.unlockWithPasskey());
  const canUsePasskey =
    Boolean(vault.stored && passkeyOf(vault.stored.document)) && passkeysExist();
  return (
    <Section
      title="Abrir o cofre"
      icon={ICONS.password}
      intro="Os dados estão cifrados neste dispositivo. O servidor não os consegue ler."
    >
      {vault.behind ? (
        <Message tone="warn">
          O cofre mudou noutro dispositivo, e não há cópia no servidor. Se guardares aqui, fica a
          versão deste dispositivo.
        </Message>
      ) : null}
      <Failure text={passkey.error} />
      {canUsePasskey ? (
        <Action look="main" icon={ICONS.finger} busy={passkey.busy} onClick={() => passkey.act()}>
          Abrir com chave de acesso
        </Action>
      ) : null}
      <Form
        onSubmit={unlock.act}
        submit={unlock.busy ? "A abrir…" : "Abrir"}
        icon={ICONS.unlock}
        busy={unlock.busy}
        error={unlock.error}
        look={canUsePasskey ? "quiet" : "main"}
      >
        <Input
          label="Palavra-passe do cofre"
          name="passphrase"
          type="password"
          autoComplete="off"
          required
        />
      </Form>
    </Section>
  );
}

/** Two equal fields for a new passphrase. */
export function NewPassphrase() {
  return (
    <>
      <Input
        label="Nova palavra-passe do cofre"
        name="passphrase"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSPHRASE}
        required
        help="Pelo menos 12 caracteres, e diferente da palavra-passe da conta. Por exemplo, quatro palavras soltas."
      />
      <Input
        label="Repete a palavra-passe do cofre"
        name="repeated"
        type="password"
        autoComplete="new-password"
        required
      />
    </>
  );
}

/** Read a new passphrase, and refuse a typing mistake. */
export function readPassphrase(form: FormData): string {
  const passphrase = String(form.get("passphrase"));
  if (passphrase.normalize("NFKC").length < MIN_PASSPHRASE) {
    throw new Error("A palavra-passe precisa de pelo menos 12 caracteres.");
  }
  if (passphrase !== form.get("repeated")) {
    throw new Error("As duas palavras-passe são diferentes.");
  }
  return passphrase;
}

function Create() {
  const { id } = useMe();
  const { save } = useVault();
  const create = useAction(async (form: FormData) =>
    save(await createVault(id, readPassphrase(form)), form.has("backup")),
  );
  return (
    <Section
      title="Criar o cofre"
      icon={ICONS.safety}
      intro="O cofre guarda os dados que as inscrições pedem. Só tu o abres. Quando partilhas, a equipa recebe só os campos que escolhes, para uma prova e durante pouco tempo."
    >
      <Form
        onSubmit={create.act}
        submit={create.busy ? "A criar…" : "Criar cofre"}
        icon={ICONS.save}
        busy={create.busy}
        error={create.error}
      >
        <NewPassphrase />
        <Check
          name="backup"
          defaultChecked
          label="Guardar uma cópia cifrada no servidor"
          help="Serve para abrires o cofre noutro dispositivo, ou se o navegador apagar os dados."
        />
        <Check
          name="understood"
          required
          label="Percebo que ninguém consegue recuperar esta palavra-passe"
          help="Se a esqueceres, tens de criar um cofre novo."
        />
      </Form>
    </Section>
  );
}

/** Bring a vault from a file. Over an open vault, it takes the place of what is there. */
export function Import({ replaces = false }: { replaces?: boolean }) {
  const { id } = useMe();
  const { save, server, stored } = useVault();
  const [file, setFile] = useState<File | null>(null);
  const load = useAction(async (form: FormData) => {
    const document = await readVaultFile(file ?? new Blob(), id);
    const open = await openWithPassphrase(document, String(form.get("passphrase"))).catch(() => {
      throw new Error("A palavra-passe não abre este ficheiro.");
    });
    const backup = replaces ? (stored?.backup ?? false) : form.has("backup");
    await save(await after(open, server?.revision ?? 0), backup);
  });
  const send = (form: FormData) => {
    if (!replaces || window.confirm("Trocar o cofre de agora pelo do ficheiro?")) {
      load.act(form);
    }
  };
  return (
    <Section
      title="Importar um cofre"
      icon={ICONS.upload}
      intro={
        replaces
          ? "O cofre do ficheiro substitui os dados, as chaves e as autorizações que tens agora."
          : "Usa o ficheiro .vault que exportaste noutro dispositivo."
      }
    >
      {load.done ? <Message tone="good">O cofre do ficheiro está aberto.</Message> : null}
      <Form
        onSubmit={send}
        submit="Importar"
        icon={ICONS.upload}
        busy={load.busy}
        error={load.error}
        look={replaces ? "quiet" : "main"}
      >
        <FilePicker
          label="Ficheiro .vault"
          accept=".vault,application/json"
          file={file}
          onFile={setFile}
        />
        <Input
          label="Palavra-passe do cofre no ficheiro"
          name="passphrase"
          type="password"
          autoComplete="off"
          required
        />
        {replaces ? null : (
          <Check name="backup" defaultChecked label="Guardar uma cópia cifrada no servidor" />
        )}
      </Form>
    </Section>
  );
}
