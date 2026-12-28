/** End the session of this browser, for every page that offers it. */

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { ask } from "../../api/client.ts";
import { forgetBrowser } from "../../api/queries.ts";
import { stopPush } from "../../push.ts";
import { useServices } from "../context.tsx";

/** Stop push here and close the session. The next person on this browser gets no notice of this one. */
export function useLogout() {
  const { api } = useServices();
  return useCallback(async () => {
    // Without a connection to the push service, the session still has to close.
    await stopPush((address) => forgetBrowser(api, address)).catch(() => undefined);
    await ask(api.POST("/api/v1/auth/logout"));
  }, [api]);
}

/** Say that nobody is signed in, so the pages change. */
export function useSignedOut() {
  const client = useQueryClient();
  return useCallback(() => client.setQueryData(["me"], null), [client]);
}
