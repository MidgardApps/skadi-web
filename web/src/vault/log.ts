/** Read the access log, and compare it with the copy in the vault. */

import { ask, type Api } from "../api/client.ts";
import { continues, keysAfter } from "../crypto/audit.ts";
import { windowed, type AuditCopy } from "./content.ts";

/** The log after a read. With `broken`, the server no longer tells the same story. */
export interface LogState {
  copy: AuditCopy;
  fresh: number;
  broken: boolean;
}

/** Read the entries after the copy, and check the hashes and signatures. */
export async function readLog(api: Api, copy: AuditCopy): Promise<LogState> {
  let state = copy;
  for (;;) {
    const page = await ask(
      api.GET("/api/v1/me/audit", { params: { query: { after: state.sequence } } }),
    );
    const keyAt = await keysAfter(state, page.handovers ?? [], page.public_key);
    const head = keyAt && (await continues(state, page.items, keyAt));
    if (!head) {
      return { copy: state, fresh: state.sequence - copy.sequence, broken: true };
    }
    state = windowed({
      ...head,
      // The key of the next entry, so a change that is still ahead is followed by the next read.
      public_key: keyAt(head.sequence + 1),
      lines: [...state.lines, ...page.items],
    });
    if (!page.more) {
      return { copy: state, fresh: state.sequence - copy.sequence, broken: false };
    }
  }
}
