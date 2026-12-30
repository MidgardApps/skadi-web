/** A button that copies a text, and says whether it worked. */

import { useState } from "react";

import { Action } from "./Form.tsx";
import { ICONS } from "./icons.ts";
import { Message } from "./States.tsx";

export function useCopy(text: string) {
  const [state, setState] = useState<"done" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      // Without HTTPS or without the permission, the browser refuses.
      setState("failed");
    }
  };
  return { state, copy };
}

type Copy = ReturnType<typeof useCopy>;

export function CopyButton({ copy, children = "Copiar" }: { copy: Copy; children?: string }) {
  return (
    <Action icon={ICONS.copy} onClick={() => void copy.copy()}>
      {children}
    </Action>
  );
}

export function CopyState({ copy, done }: { copy: Copy; done: string }) {
  if (copy.state === null) {
    return null;
  }
  return copy.state === "done" ? (
    <Message tone="good">{done}</Message>
  ) : (
    <Message tone="bad">O navegador não deixou copiar. Seleciona o texto e copia-o.</Message>
  );
}
