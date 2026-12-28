/** Account numbers. The two check digits find a typing mistake before a transfer goes to somebody else. */

// How long the number of a country is. Others are checked by their digits only.
const LENGTHS: Readonly<Record<string, number>> = { PT: 25, ES: 24, FR: 27, DE: 22, BR: 29 };

/** Return the number without spaces and in capital letters, or nothing when it cannot be right. */
export function readIban(text: string): string | null {
  const iban = text.replaceAll(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) {
    return null;
  }
  if ((LENGTHS[iban.slice(0, 2)] ?? iban.length) !== iban.length) {
    return null;
  }
  // The country and the check digits go to the end, and a letter counts as a number from 10 to 35.
  const digits = [...iban.slice(4), ...iban.slice(0, 4)].map((char) => Number.parseInt(char, 36));
  return BigInt(digits.join("")) % 97n === 1n ? iban : null;
}

/** Write the number in groups of four, as on paper. */
export function formatIban(iban: string): string {
  return iban.replaceAll(/.{4}(?=.)/g, "$& ");
}
