import { useState } from "react";

import { readTable } from "../../files.ts";
import { readCsv, type Table } from "../../tables.ts";
import { useAction } from "../context.tsx";
import { FilePicker } from "./FilePicker.tsx";
import { Form, TextArea, value } from "./Form.tsx";
import { ICONS } from "./icons.ts";

/** Read a table from a file or from pasted text. Nothing is sent from here. */
export function TableInput({
  accept,
  formats,
  onTable,
}: {
  accept: string;
  formats: string;
  onTable: (table: Table) => void | Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const read = useAction(async (form: FormData) => {
    const text = value(form, "text");
    if (!file && !text) {
      throw new Error("Escolhe um ficheiro ou cola uma tabela.");
    }
    await onTable(file ? await readTable(file) : readCsv(text));
  });
  return (
    <Form
      onSubmit={read.act}
      submit={read.busy ? "A ler…" : "Ler tabela"}
      icon={ICONS.accesses}
      busy={read.busy}
      error={read.error}
    >
      <FilePicker label="Ficheiro" accept={accept} help={formats} file={file} onFile={setFile} />
      {file ? null : <TextArea label="Ou cola aqui a tabela" name="text" spellCheck={false} />}
    </Form>
  );
}
