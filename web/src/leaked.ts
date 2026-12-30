/**
 * Refuse a password that is in a public list of stolen ones. Only the first five characters of its
 * SHA-1 leave the browser, which hundreds of passwords share. The password of the vault is never asked.
 */

import { utf8 } from "./crypto/bytes.ts";

const RANGE = "https://api.pwnedpasswords.com/range/";
const PREFIX = 5;
const WAIT_MS = 4000;

async function sha1(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", utf8(text)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/** Tell whether a password was seen in a leak. Without an answer it was not. */
async function isLeaked(password: string): Promise<boolean> {
  const hash = await sha1(password);
  const answer = await fetch(RANGE + hash.slice(0, PREFIX), {
    // Every answer gets the same size, so the network does not see which one it was.
    headers: { "Add-Padding": "true" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(WAIT_MS),
  });
  if (!answer.ok) {
    return false;
  }
  const rest = `${hash.slice(PREFIX)}:`;
  const line = (await answer.text()).split("\n").find((item) => item.startsWith(rest));
  // The lines that only fill the answer have a count of zero.
  return line !== undefined && Number(line.slice(rest.length)) > 0;
}

/** Read the new password of a form, and refuse one that a list of stolen passwords has. */
export async function newPasswordOf(form: FormData): Promise<string> {
  const password = String(form.get("password"));
  // The list may be down. The server still refuses the most common passwords.
  if (await isLeaked(password).catch(() => false)) {
    throw new Error(
      "Esta palavra-passe está numa lista pública de palavras-passe roubadas. Escolhe outra, que não uses em mais lado nenhum.",
    );
  }
  return password;
}
