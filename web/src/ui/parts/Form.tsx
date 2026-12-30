/** Form controls with their labels, help, and errors. */

import {
  useId,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

import type { Icon } from "./icons.ts";
import { Failure } from "./States.tsx";
import { buttonClass, CONTROL, type Look } from "./styles.ts";

interface Labelled {
  label: string;
  help?: ReactNode;
  problem?: string;
  icon?: Icon;
}

interface Described {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

function Frame({
  label,
  help,
  problem,
  icon: Icon,
  children,
}: Labelled & { children: (props: Described) => ReactNode }) {
  const id = useId();
  const described = [help ? `${id}-help` : "", problem ? `${id}-problem` : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium text-ink">
        {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0 text-soft" /> : null}
        {label}
      </label>
      {children({
        id,
        ...(described ? { "aria-describedby": described } : {}),
        ...(problem ? { "aria-invalid": true } : {}),
      })}
      {help ? (
        <p id={`${id}-help`} className="text-xs text-soft">
          {help}
        </p>
      ) : null}
      {problem ? (
        <p id={`${id}-problem`} className="text-xs font-medium text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** A text, date, or number input. */
export function Input({ label, help, problem, icon, ...rest }: Labelled & ComponentProps<"input">) {
  return (
    <Frame label={label} help={help} problem={problem} icon={icon}>
      {(frame) => <input {...rest} {...frame} className={CONTROL} />}
    </Frame>
  );
}

/** A text of several lines. */
export function TextArea({
  label,
  help,
  problem,
  icon,
  ...rest
}: Labelled & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Frame label={label} help={help} problem={problem} icon={icon}>
      {(frame) => <textarea rows={4} {...rest} {...frame} className={CONTROL} />}
    </Frame>
  );
}

type Options = readonly (readonly [string, string])[];

/** A list to choose one value from. */
export function Select({
  label,
  help,
  problem,
  icon,
  options,
  ...rest
}: Labelled & { options: Options } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Frame label={label} help={help} problem={problem} icon={icon}>
      {(frame) => (
        <select {...rest} {...frame} className={CONTROL}>
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      )}
    </Frame>
  );
}

/** A choice that is on or off. */
export function Check({
  label,
  help,
  ...rest
}: { label: ReactNode; help?: string } & ComponentProps<"input">) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2 text-sm text-ink">
      <input type="checkbox" {...rest} className="mt-0.5 size-5 shrink-0 accent-(--accent)" />
      <span>
        {label}
        {help ? <span className="block text-xs text-soft">{help}</span> : null}
      </span>
    </label>
  );
}

interface FormProps {
  onSubmit: (values: FormData) => void;
  submit: string;
  icon?: Icon;
  busy: boolean;
  error?: string;
  look?: Look;
  extra?: ReactNode;
  children?: ReactNode;
}

/** A form that shows its error next to its button. */
export function Form({
  onSubmit,
  submit,
  icon: Icon,
  busy,
  error = "",
  look = "main",
  extra,
  children,
}: FormProps) {
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  };
  return (
    <form onSubmit={send} className="space-y-4">
      {children}
      <Failure text={error} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={buttonClass(look)}>
          {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
          {submit}
        </button>
        {extra}
      </div>
    </form>
  );
}

/** Read one value of a form as text. */
export function value(form: FormData, name: string): string {
  const found = form.get(name);
  return typeof found === "string" ? found.trim() : "";
}

/** Read one value of a form as a number, or nothing when it is empty. */
export function numeric(form: FormData, name: string): number | null {
  const text = value(form, name).replace(",", ".");
  const number = Number(text);
  return text && Number.isFinite(number) ? number : null;
}

interface ActionProps {
  look?: Look;
  busy?: boolean;
  /** Question to answer before something that cannot be undone. */
  confirm?: string;
  label?: string;
  icon?: Icon;
  onClick: () => void;
  children: ReactNode;
}

/** A button that does one thing. */
export function Action({
  look = "quiet",
  busy = false,
  confirm,
  label,
  icon: Icon,
  onClick,
  children,
}: ActionProps) {
  const click = () => {
    if (!confirm || window.confirm(confirm)) {
      onClick();
    }
  };
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={label}
      onClick={click}
      className={buttonClass(look)}
    >
      {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
      {children}
    </button>
  );
}
