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
const count = (length: number): Options =>
  Array.from({ length }, (_, at) => String(at).padStart(2, "0")).map((text) => [text, text]);
const HOURS = count(24);
const MINUTES = count(60);

/** The time from 00:00 to 23:59. The field of the browser follows its language, and can show 1 PM for 13:00. */
function Time({
  of,
  value,
  onChange,
  ...rest
}: Pick<PartProps, "of" | "value" | "required" | "onChange"> & { disabled: boolean }) {
  const [hour = "", minute = ""] = value.split(":");
  return (
    <div className="grid min-w-36 flex-1 grid-cols-2 gap-2">
      <Part
        of={of}
        name="hora"
        options={HOURS}
        value={hour}
        onChange={(next) => onChange(next && `${next}:${minute || "00"}`)}
        {...rest}
      />
      <Part
        of={of}
        name="minuto"
        options={MINUTES}
        value={minute}
        onChange={(next) => onChange(next && `${hour || "00"}:${next}`)}
        {...rest}
      />
    </div>
  );
}

/** A time without a date, which may stay empty. The form gets "" or "HH:MM". */
export function TimeField({
  label,
  name,
  defaultValue = "",
}: {
  label: string;
  name: string;
  defaultValue?: string;
}) {
  const [time, setTime] = useState(defaultValue.slice(0, 5));
  return (
    <fieldset className="min-w-0 space-y-1">
      <legend className="text-sm font-medium text-ink">{label}</legend>
      <input type="hidden" name={name} value={time} />
      <Time of={label} value={time} required={false} disabled={false} onChange={setTime} />
    </fieldset>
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

function Remark({ text, look }: { text: string | undefined; look: string }) {
  return text ? <p className={`text-xs ${look}`}>{text}</p> : null;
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
  help,
  problem,
}: {
  label: string;
  name: string;
  years: readonly string[];
  defaultValue?: string;
  withTime?: boolean;
  required?: boolean;
  help?: string;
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
          <Time of={label} value={time} required={asked} disabled={!parts.day} onChange={setTime} />
        ) : null}
      </div>
      <Remark text={help} look="text-soft" />
      <Remark text={problem} look="font-medium text-danger" />
    </fieldset>
  );
}
