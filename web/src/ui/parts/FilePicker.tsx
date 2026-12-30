/** A place to choose a file or to drop one. It shows the name, so nobody sends the wrong file. */

import { FileCheck, X } from "lucide-react";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";

import { ICONS } from "./icons.ts";

export function FilePicker({
  label,
  accept,
  help,
  file,
  onFile,
}: {
  label: string;
  accept: string;
  help?: ReactNode;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    onFile(event.dataTransfer.files[0] ?? file);
  };
  const clear = () => {
    // Without this, the same file could not be chosen again.
    if (input.current) {
      input.current.value = "";
    }
    onFile(null);
  };
  const Icon = file ? FileCheck : ICONS.upload;
  return (
    <div className="space-y-1">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex min-h-20 items-center gap-3 rounded-lg border-2 border-dashed p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${over ? "border-accent bg-accent-soft" : "border-edge bg-surface"}`}
      >
        <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0 text-sm">
            <span className="block font-medium text-ink">{label}</span>
            <span aria-hidden="true" className="block break-words text-soft">
              {file ? file.name : "Escolhe um ficheiro, ou larga-o aqui"}
            </span>
          </span>
        </label>
        <input
          ref={input}
          id={id}
          type="file"
          accept={accept}
          aria-describedby={help ? `${id}-help` : undefined}
          onChange={(event) => onFile(event.target.files?.[0] ?? null)}
          className="sr-only"
        />
        {file ? (
          <button
            type="button"
            aria-label={`Tirar o ficheiro ${file.name}`}
            onClick={clear}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-soft hover:bg-strong hover:text-ink"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        ) : null}
      </div>
      {help ? (
        <p id={`${id}-help`} className="text-xs text-soft">
          {help}
        </p>
      ) : null}
    </div>
  );
}
