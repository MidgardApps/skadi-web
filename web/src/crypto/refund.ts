/** The sealed document of a refund (protocol, section 8): the account, and maybe a receipt. */

import { readIban } from "../iban.ts";
import { context, fromBase64, text, toBase64, type Bytes } from "./bytes.ts";
import { padded } from "./envelope.ts";
import {
  seal,
  unseal,
  type Bound,
  type KeyPair,
  type PublicKeys,
  type Sealed,
} from "./primitives.ts";

/** What a receipt can be. Anything else is not opened. */
const RECEIPTS = ["image/webp", "image/jpeg", "application/pdf"] as const;
const MOST = 2 * 1024 * 1024;
const HOLDER_MAX_CHARS = 500;

export interface Receipt {
  type: (typeof RECEIPTS)[number];
  file: Bytes;
}

export interface Account {
  holder: string;
  iban: string;
  receipt?: Receipt;
}

/** Everything that the encryption authenticates, besides the names of the fields. */
export interface RefundAddress {
  teamId: string;
  teamKeyVersion: number;
  athleteId: string;
  id: string;
  amountCents: number;
}

type FieldName = "holder" | "iban" | "receipt";

export interface SealedAccount {
  team_key_version: number;
  fields: FieldName[];
  sealed: Sealed;
}

function refundContext(address: RefundAddress, fields: readonly string[]): Bound {
  return (protocol) =>
    context(
      `skadi/refund/${protocol}`,
      address.teamId,
      address.teamKeyVersion,
      address.athleteId,
      address.id,
      address.amountCents,
      [...fields].sort().join(","),
    );
}

/** Encrypt an account for the admins of a team. */
export async function sealAccount(
  team: PublicKeys,
  address: RefundAddress,
  { holder, iban, receipt }: Account,
): Promise<SealedAccount> {
  const values = {
    holder,
    iban,
    ...(receipt ? { receipt: `${receipt.type},${toBase64(receipt.file)}` } : {}),
  };
  const plain = padded(values);
  if (plain.length > MOST) {
    throw new Error("O recibo é demasiado grande. Envia uma fotografia ou um PDF mais pequeno.");
  }
  const fields = Object.keys(values).sort() as FieldName[];
  return {
    team_key_version: address.teamKeyVersion,
    fields,
    sealed: await seal(team, plain, refundContext(address, fields)),
  };
}

function readReceipt(value: string): Receipt {
  const comma = value.indexOf(",");
  const type = RECEIPTS.find((known) => known === value.slice(0, comma));
  if (!type) {
    throw new Error("the receipt is neither a picture nor a PDF");
  }
  return { type, file: fromBase64(value.slice(comma + 1)) };
}

/** Decrypt an account. Fails when the message was sealed for another request, amount, or key. */
export async function openAccount(
  teamKey: KeyPair,
  address: RefundAddress,
  { fields, sealed }: { fields: readonly string[]; sealed: Sealed },
): Promise<Account> {
  const opened = await unseal(teamKey, sealed, refundContext(address, fields));
  const found = (JSON.parse(text(opened)) as { fields?: Record<string, unknown> } | null)?.fields;
  const { holder, iban, receipt } = found ?? {};
  if (typeof holder !== "string" || holder.length > HOLDER_MAX_CHARS || typeof iban !== "string") {
    throw new Error("the document holds no account");
  }
  const right = readIban(iban);
  if (!right) {
    throw new Error("the check digits of the account number are wrong");
  }
  return {
    holder,
    iban: right,
    ...(typeof receipt === "string" ? { receipt: readReceipt(receipt) } : {}),
  };
}
