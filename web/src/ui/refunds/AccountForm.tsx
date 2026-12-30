import { useState, type ReactNode } from "react";

import type { Bytes } from "../../crypto/bytes.ts";
import { ofTeam } from "../../crypto/envelope.ts";
import type { Account, Receipt } from "../../crypto/refund.ts";
import { readIban } from "../../iban.ts";
import { redraw } from "../../picture.ts";
import type { OpenVault } from "../../vault/content.ts";
import type { KeyTrust } from "../../vault/share.ts";
import { useAction } from "../context.tsx";
import { FilePicker } from "../parts/FilePicker.tsx";
import { Form, Input, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { useTeam } from "../session.tsx";
import { useTrust } from "../vault/Trust.tsx";

// The sealed document has room for 2 MiB, and the text of a file is a third longer than the file.
const MOST = 1_400_000;
const SIDE = 1600;

const starts = (file: Bytes, text: string) =>
  [...text].every((char, index) => file[index] === char.charCodeAt(0));

/** Read a PDF as it is, or draw a picture again without the place and the camera. */
async function readReceipt(file: Blob): Promise<Receipt> {
  const first = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (starts(first, "%PDF-")) {
    if (file.size > MOST) {
      throw new Error("Este PDF é demasiado grande. O limite são 1,4 MB.");
    }
    return { type: "application/pdf", file: new Uint8Array(await file.arrayBuffer()) };
  }
  const frame = (width: number, height: number) => {
    const scale = Math.min(1, SIDE / Math.max(width, height));
    const to = [Math.round(width * scale), Math.round(height * scale)] as const;
    return { x: 0, y: 0, from: [width, height], to } as const;
  };
  const drawn = await redraw(file, frame, MOST);
  return { type: starts(drawn, "RIFF") ? "image/webp" : "image/jpeg", file: drawn };
}

async function readForm(form: FormData, file: File | null): Promise<Account> {
  const iban = readIban(value(form, "iban"));
  if (!iban) {
    throw new Error("Este IBAN não é válido. Confirma os algarismos.");
  }
  const receipt = file ? { receipt: await readReceipt(file) } : {};
  return { holder: value(form, "holder"), iban, ...receipt };
}

/** Ask for the account number, and seal it for the team. */
export function AccountForm({
  open,
  submit,
  send,
  onDone,
  children,
}: {
  open: OpenVault;
  submit: string;
  send: (team: KeyTrust, account: Account, form: FormData) => Promise<void>;
  onDone: () => void;
  children?: ReactNode;
}) {
  const { trusted: team, remember, around } = useTrust(open, ofTeam(useTeam().id));
  const [file, setFile] = useState<File | null>(null);
  const save = useAction(async (form: FormData) => {
    if (!team) {
      throw new Error("Confirma primeiro a chave da equipa.");
    }
    await send(team, await readForm(form, file), form);
    await remember();
  }, onDone);
  return (
    <Form
      icon={ICONS.send}
      onSubmit={save.act}
      submit={submit}
      busy={save.busy || !team}
      error={save.error}
    >
      {around(
        <div className="grid gap-4 sm:grid-cols-2">
          {children}
          <Input
            label="Titular da conta"
            name="holder"
            defaultValue={open.content.profile.full_name}
            maxLength={120}
            required
          />
          <Input label="IBAN" name="iban" autoComplete="off" maxLength={50} required />
          <div className="sm:col-span-2">
            <FilePicker
              label="Recibo"
              accept="image/*,application/pdf"
              help="Opcional. Uma fotografia perde o local e a câmara. Um PDF segue como está."
              file={file}
              onFile={setFile}
            />
          </div>
        </div>,
      )}
      <p className="text-xs text-soft">
        O titular, o IBAN e o recibo são cifrados neste dispositivo. Só os administradores da equipa
        os abrem, e isso fica no teu registo. São apagados 30 dias depois de o pedido fechar, ou ao
        fim de 180 dias.
      </p>
    </Form>
  );
}
