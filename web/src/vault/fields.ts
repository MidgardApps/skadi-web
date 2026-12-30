/** The enrollment data of an athlete: names, order, and checks. */

import type { FieldName, Profile } from "../crypto/vault.ts";

/** The groups of the form. */
export type FieldGroup = "person" | "contact" | "sport";

interface Field {
  name: FieldName;
  label: string;
  type: "text" | "date" | "tel" | "select";
  group: FieldGroup;
  help?: string;
  options?: readonly (readonly [string, string])[];
  autoComplete?: string;
  /** The keyboard of a phone shows only digits. */
  digits?: true;
}

/** Every field, in the order of the form. */
export const FIELDS: readonly Field[] = [
  {
    name: "full_name",
    label: "Nome completo",
    type: "text",
    group: "person",
    autoComplete: "name",
  },
  {
    name: "birth_date",
    label: "Data de nascimento",
    type: "date",
    group: "person",
    autoComplete: "bday",
  },
  {
    name: "gender",
    label: "Género",
    type: "select",
    group: "person",
    options: [
      ["F", "Feminino"],
      ["M", "Masculino"],
      ["X", "Outro"],
    ],
    autoComplete: "sex",
  },
  {
    name: "nationality",
    label: "Nacionalidade",
    type: "text",
    group: "person",
    help: "Duas letras, como PT.",
    autoComplete: "country",
  },
  {
    name: "id_document",
    label: "Cartão de Cidadão ou BI",
    type: "text",
    group: "person",
    help: "Só os 9 algarismos, como 00000000 0. Os 3 caracteres finais do cartão não são precisos.",
    digits: true,
  },
  {
    name: "tax_number",
    label: "NIF",
    type: "text",
    group: "person",
    help: "Nove algarismos.",
    digits: true,
  },
  {
    name: "phone",
    label: "Telemóvel",
    type: "tel",
    group: "contact",
    help: "Nove algarismos, como 912345678. De outro país, com o indicativo, como +34600000000.",
    autoComplete: "tel",
  },
  {
    name: "emergency_contact",
    label: "Contacto de emergência",
    type: "text",
    group: "contact",
    help: "Nome e telefone.",
  },
  {
    name: "shirt_size",
    label: "Tamanho da t-shirt",
    type: "select",
    group: "sport",
    options: ["XXS", "XS", "S", "M", "L", "XL", "XXL"].map((size) => [size, size] as const),
  },
  { name: "license_number", label: "Licença FPA ou ATRP", type: "text", group: "sport" },
  { name: "license_expiry", label: "Validade da licença", type: "date", group: "sport" },
  { name: "medical_expiry", label: "Validade do exame médico", type: "date", group: "sport" },
  {
    name: "meal_preference",
    label: "Refeição",
    type: "text",
    group: "sport",
    help: "Por exemplo, vegetariana.",
  },
];

const LABELS = new Map([
  ...FIELDS.map((field) => [field.name as string, field.label] as const),
  // The document of a refund, which the access log also names.
  ["holder", "Titular da conta"],
  ["iban", "IBAN"],
  ["receipt", "Recibo"],
]);

/** What a registration form usually asks for. */
export const USUAL: readonly FieldName[] = [
  "full_name",
  "birth_date",
  "gender",
  "nationality",
  "id_document",
  "tax_number",
  "phone",
  "emergency_contact",
  "shirt_size",
  "license_number",
];

/** Name a field in Portuguese. */
export function fieldLabel(name: string): string {
  return LABELS.get(name) ?? name;
}

/** List the fields that have a value. */
export function filled(profile: Profile): FieldName[] {
  return FIELDS.map((field) => field.name).filter((name) => Boolean(profile[name]));
}

/** Check the last of nine digits. Tax numbers and identity cards of Portugal use the same rule. */
function hasControlDigit(value: string): boolean {
  const sum = [...value.slice(0, 8)].reduce(
    (total, digit, index) => total + Number(digit) * (9 - index),
    0,
  );
  const rest = sum % 11;
  return Number(value[8]) === (rest < 2 ? 0 : 11 - rest);
}

/** Check a Portuguese tax number. */
export function validTaxNumber(value: string): boolean {
  return /^[1-9]\d{8}$/.test(value) && hasControlDigit(value);
}

/** Check the nine digits of a Portuguese identity card: eight of the number, and its control digit. */
export function validCitizenNumber(value: string): boolean {
  return /^\d{9}$/.test(value) && hasControlDigit(value);
}

const isPortuguese = (profile: Profile): boolean => (profile.nationality ?? "PT") === "PT";

const CHECKS: Partial<Record<FieldName, (value: string, profile: Profile) => string | null>> = {
  nationality: (value) =>
    /^[A-Z]{2}$/.test(value) ? null : "Usa as duas letras do país, como PT.",
  id_document: (value, profile) =>
    !isPortuguese(profile) || validCitizenNumber(value)
      ? null
      : "Este número não é válido. Confirma os 9 algarismos.",
  phone: (value) =>
    /^(?:\+3519\d{8}|\+(?!351)[1-9]\d{6,14})$/.test(value)
      ? null
      : "Este número não é válido. Usa 9 algarismos, ou o indicativo do país.",
  tax_number: (value, profile) =>
    !isPortuguese(profile) || validTaxNumber(value)
      ? null
      : "Este NIF não é válido. Confirma os algarismos.",
};

/** A whole Portuguese card, without spaces: nine digits, two letters or digits, and one digit. */
const WHOLE_CARD = /^(\d{9})[A-Z\d]{2}\d$/i;

const compact = (value: string): string => value.replaceAll(/\s/g, "");

/** How to tidy each code. The other fields only lose the space around them. */
const TIDY: Partial<Record<FieldName, (value: string) => string>> = {
  nationality: (value) => compact(value).toUpperCase(),
  tax_number: compact,
  // A number without a country code is Portuguese.
  phone: (value) =>
    compact(value)
      .replace(/^00/, "+")
      .replace(/^(?=9\d{8}$)/, "+351"),
  id_document: (value) => {
    const code = compact(value);
    // Nobody needs the last three characters of the card, so they are not kept.
    return WHOLE_CARD.exec(code)?.[1] ?? (/^\d+$/.test(code) ? code : value.trim());
  },
};

/** Tidy the values, as a form gives them. */
export function tidy(profile: Profile): Profile {
  const entries = Object.entries(profile) as [FieldName, string][];
  return Object.fromEntries(
    entries
      .map(([name, value]) => [name, TIDY[name]?.(value) ?? value.trim()] as const)
      .filter(([, value]) => value),
  );
}

/** Find values that a registration form would refuse. */
export function problems(profile: Profile): Partial<Record<FieldName, string>> {
  const found = filled(profile).map(
    (name) => [name, CHECKS[name]?.(profile[name] ?? "", profile) ?? null] as const,
  );
  return Object.fromEntries(found.filter(([, problem]) => problem));
}

/** Find the new values that a registration form would refuse. What was stored before never blocks. */
export function newProblems(profile: Profile, stored: Profile): Partial<Record<FieldName, string>> {
  const found = Object.entries(problems(profile)) as [FieldName, string][];
  return Object.fromEntries(found.filter(([name]) => profile[name] !== stored[name]));
}

const DAY = 86_400_000;
const NOTICE_DAYS = 30;

/** A document that ends soon or has ended. */
interface Expiry {
  name: FieldName;
  label: string;
  day: string;
  expired: boolean;
}

/** List documents that end within 30 days. */
export function expiring(profile: Profile, today: string): Expiry[] {
  const limit = new Date(Date.parse(today) + NOTICE_DAYS * DAY).toISOString().slice(0, 10);
  return (["license_expiry", "medical_expiry"] as const).flatMap((name) => {
    const day = profile[name];
    return day && day <= limit
      ? [{ name, label: fieldLabel(name), day, expired: day < today }]
      : [];
  });
}
