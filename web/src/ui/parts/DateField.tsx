/** One date for every form: year, then month, then day, and a time when the form needs it. */

import { useState } from "react";

import {
  daysOf,
  isWhole,
  joinDate,
  MONTHS,
  splitDate,
  withYearOf,
  type DateParts,
} from "../../dateParts.ts";
import { ICONS } from "./icons.ts";
import { CONTROL } from "./styles.ts";

type Options = readonly (readonly [string, string])[];

interface PartProps {
  /** The name of the whole date, so that a screen reader says "Data: ano". */
  of: string;
  name: string;
  options: Options;
  value: string;
  required: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}

function Part({ of, name, options, value, required, disabled, onChange }: PartProps) {
  return (
    <select
      aria-label={`${of}: ${name}`}
      required={required}
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${CONTROL} min-w-0 disabled:opacity-60`}
    >
      <option value="">{name.charAt(0).toUpperCase() + name.slice(1)}</option>
      {options.map(([code, text]) => (
        <option key={code} value={code}>
          {text}
        </option>
      ))}
    </select>
  );
}

const same = (code: string) => [code, String(Number(code))] as const;

function Hour({
  of,
  onChange,
  ...rest
}: Pick<PartProps, "of" | "value" | "required" | "disabled" | "onChange">) {
  return (
    <input
      type="time"
      aria-label={`${of}: hora`}
      onChange={(event) => onChange(event.target.value)}
      className={`${CONTROL} min-w-28 flex-1 disabled:opacity-60`}
      {...rest}
    />
  );
}

/** Keep what is chosen. The form only gets a whole date. */
function useDate(initial: string) {
  const [first = "", hour = ""] = initial.split("T");
  const [date, setDate] = useState(first);
  const [time, setTime] = useState(hour);
  const parts = splitDate(date);
  const pick = (change: Partial<DateParts>) => setDate(joinDate({ ...parts, ...change }));
  const text = isWhole(date) ? date : "";
  return { first, parts, pick, time, setTime, day: text, moment: text && `${text}T${time}` };
}

/**
 * The form gets the value "" or "YYYY-MM-DD", and with a time "YYYY-MM-DDTHH:MM". Once a year is
 * chosen, the browser asks for the rest, so nobody sends half a date.
 */
export function DateField({
  label,
  name,
  years,
  defaultValue = "",
  withTime = false,
  required = false,
  problem,
}: {
  label: string;
  name: string;
  years: readonly string[];
  defaultValue?: string;
  withTime?: boolean;
  required?: boolean;
  problem?: string;
}) {
  const { first, parts, pick, time, setTime, day, moment } = useDate(defaultValue);
  const asked = required || parts.year !== "";
  return (
    <fieldset className="min-w-0 space-y-1">
      <legend className="flex items-center gap-1.5 text-sm font-medium text-ink">
        <ICONS.month aria-hidden="true" className="size-4 shrink-0 text-soft" />
        {label}
      </legend>
      <input type="hidden" name={name} value={withTime ? moment : day} />
      <div className="flex flex-wrap gap-2">
        <div className="grid min-w-60 flex-[3] grid-cols-[5fr_7fr_4fr] gap-2">
          <Part
            of={label}
            name="ano"
            options={withYearOf(years, first).map((year) => [year, year])}
            value={parts.year}
            required={asked}
            onChange={(year) => pick(year ? { year } : { year, month: "", day: "" })}
          />
          <Part
            of={label}
            name="mês"
            options={MONTHS}
            value={parts.month}
            required={asked}
            disabled={!parts.year}
            onChange={(month) => pick({ month })}
          />
          <Part
            of={label}
            name="dia"
            options={daysOf(parts.year, parts.month).map(same)}
            value={parts.day}
            required={asked}
            disabled={!parts.month}
            onChange={(day) => pick({ day })}
          />
        </div>
        {withTime ? (
          <Hour of={label} value={time} required={asked} disabled={!parts.day} onChange={setTime} />
        ) : null}
      </div>
      {problem ? <p className="text-xs font-medium text-danger">{problem}</p> : null}
    </fieldset>
  );
}
