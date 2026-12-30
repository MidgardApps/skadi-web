/** A change that needs the password and a code, so an open browser alone changes nothing. */

import type { ReactNode } from "react";

import type { useAction } from "../context.tsx";
import { Proof } from "../account/Proof.tsx";
import { Action, Form } from "../parts/Form.tsx";
import type { Icon } from "../parts/icons.ts";
import type { Look } from "../parts/styles.ts";

export function ProofForm({
  action,
  submit,
  icon,
  look,
  onCancel,
  children,
}: {
  action: Pick<ReturnType<typeof useAction<FormData>>, "act" | "busy" | "error">;
  submit: string;
  icon: Icon;
  look?: Look;
  onCancel?: () => void;
  children?: ReactNode;
}) {
  return (
    <Form
      onSubmit={action.act}
      submit={submit}
      icon={icon}
      look={look}
      busy={action.busy}
      error={action.error}
      extra={onCancel ? <Action onClick={onCancel}>Cancelar</Action> : null}
    >
      {children}
      <div className="grid gap-4 sm:grid-cols-2">
        <Proof />
      </div>
    </Form>
  );
}
