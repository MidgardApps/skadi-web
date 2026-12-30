/** Dates chosen as year, then month, then day. A value is "", "YYYY", "YYYY-MM", or "YYYY-MM-DD". */

const monthName = new Intl.DateTimeFormat("pt-PT", { month: "long", timeZone: "UTC" });

export interface DateParts {
  year: string;
  month: string;
  day: string;
}

const two = (number: number) => String(number).padStart(2, "0");

/** The months, numbered "01" to "12", with their names. */
export const MONTHS: readonly (readonly [string, string])[] = Array.from(
  { length: 12 },
  (_, at) => {
    const name = monthName.format(new Date(Date.UTC(2026, at, 1)));
    return [two(at + 1), name.charAt(0).toUpperCase() + name.slice(1)] as const;
  },
);

export function splitDate(value: string): DateParts {
  const [year = "", month = "", day = ""] = value.split("-");
  return { year, month, day };
}

function daysIn(year: string, month: string): number {
  return year && month ? new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate() : 31;
}

/** The days of a month, "01" to at most "31". */
export function daysOf(year: string, month: string): string[] {
  return Array.from({ length: daysIn(year, month) }, (_, at) => two(at + 1));
}

/** Join what is chosen. A later part needs the earlier ones, and a day never passes the end of the month. */
export function joinDate({ year, month, day }: DateParts): string {
  if (!year || !month) {
    return year;
  }
  return day
    ? `${year}-${month}-${two(Math.min(Number(day), daysIn(year, month)))}`
    : `${year}-${month}`;
}

/** Tell whether a date has its three parts. */
export function isWhole(value: string): boolean {
  return value.length === 10;
}

/** The years from one to another, in the order of the numbers given. */
export function yearsFrom(first: number, last: number): string[] {
  const step = first <= last ? 1 : -1;
  return Array.from({ length: Math.abs(last - first) + 1 }, (_, at) => String(first + at * step));
}

/** The years of races: from some years back to a few ahead. */
export function raceYears(now: number): string[] {
  return yearsFrom(now - 1, now + 3);
}

/** The years offered, and the one of `value` when it is not among them, so a stored date always shows. */
export function withYearOf(years: readonly string[], value: string): readonly string[] {
  const { year } = splitDate(value);
  return year === "" || years.includes(year) ? years : [year, ...years];
}
