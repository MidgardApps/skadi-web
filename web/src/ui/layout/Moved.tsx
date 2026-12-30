/** Old addresses, which mails and bookmarks still hold. */

import { Navigate, useLocation } from "react-router";

import { useTeam } from "../session.tsx";

/** Go to the new address of a page, with the same filters. */
export function Moved({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={{ pathname: to, search }} relative="path" replace />;
}

/** The old list of all races. Athletes vote in the season now. */
export function OldDiscover() {
  return useTeam().admin ? (
    <Moved to="../gerir/provas" />
  ) : (
    <Navigate to="..?vista=votar" relative="path" replace />
  );
}
