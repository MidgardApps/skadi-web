/** Who is signed in, and what they are in the team of the address. */

import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router";

import type { Schemas } from "../api/client.ts";
import { useServices } from "./context.tsx";
import { FactorNeeded } from "./account/FactorNeeded.tsx";
import { NotFound } from "./layout/NotFound.tsx";
import { Loaded } from "./parts/States.tsx";

type Me = Schemas["Me"];

const MeContext = createContext<Me | null>(null);

/** Show the pages below only to somebody who signed in. */
export function SignedIn() {
  const { read } = useServices();
  const query = useQuery(read.me());
  const here = useLocation();
  return (
    <Loaded query={query}>
      {(me) =>
        me ? (
          // Another account starts with new pages, so no open vault and no half-filled form goes over to it.
          <MeContext key={me.id} value={me}>
            <Outlet />
          </MeContext>
        ) : (
          <Navigate
            to={`/entrar?from=${encodeURIComponent(`${here.pathname}${here.search}${here.hash}`)}`}
            replace
          />
        )
      }
    </Loaded>
  );
}

/** Return the account. Only for pages below `SignedIn`. */
export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) {
    throw new Error("nobody is signed in");
  }
  return me;
}

/** The team of the address. */
interface CurrentTeam {
  id: string;
  name: string;
  admin: boolean;
}

/** Return the team of the address, or nothing when the account is not in it. */
export function useMaybeTeam(): CurrentTeam | null {
  const { team = "" } = useParams();
  const found = useMe().teams.find((item) => item.id === team);
  return found ? { id: found.id, name: found.name, admin: found.role === "admin" } : null;
}

/** Return the team of the address. Only for pages below `InTeam`. */
export function useTeam(): CurrentTeam {
  const team = useMaybeTeam();
  if (!team) {
    throw new Error("no team");
  }
  return team;
}

const NONE: readonly string[] = [];

/** Return the sections that this member runs. An admin of the team runs them all, and gets none here. */
export function useLeads(): readonly string[] {
  const { read } = useServices();
  const { id, admin } = useTeam();
  return useQuery({ ...read.team(id), enabled: !admin }).data?.leads ?? NONE;
}

/** Tell whether a race of a section is for this member. Nothing means the whole team. */
export function useMine(sectionId: string | null): boolean {
  const { read } = useServices();
  const { data } = useQuery({ ...read.sections(useTeam().id), enabled: sectionId !== null });
  return sectionId === null || Boolean(data?.find((row) => row.id === sectionId)?.role);
}

/** Tell whether the account runs the team or one of its sections. */
export function useManages(): boolean {
  const { admin } = useTeam();
  const leads = useLeads();
  return admin || leads.length > 0;
}

/** Return the section of a race in the season. Nothing means the whole team. */
export function sectionOf(entry: Schemas["SeasonRace"] | null | undefined): string | null {
  return entry?.terms.section_id ?? null;
}

/** Tell whether the account decides about a race, by its section. Nothing means the whole team. */
export function useDecides(sectionId: string | null): boolean {
  const { admin } = useTeam();
  const leads = useLeads();
  return admin || (sectionId !== null && leads.includes(sectionId));
}

/**
 * Tell whether the account decides about the results and circuits of a race. They belong to the race, so
 * an admin of any section that goes is enough.
 */
export function useDecidesAny(entry: Schemas["SeasonRace"] | null | undefined): boolean {
  const { admin } = useTeam();
  const leads = useLeads();
  const mine = entry?.entries.some(({ section_id: id }) => id !== null && leads.includes(id));
  return admin || Boolean(mine);
}

/** Show the pages below only to members, or only to admins of the team. */
export function InTeam({ admins = false }: { admins?: boolean }) {
  const team = useMaybeTeam();
  if (!team) {
    return <NotFound />;
  }
  return team.admin || !admins ? <Outlet /> : <WithoutRights id={team.id} />;
}

/** Show the pages below only to somebody who runs the team or one of its sections. */
export function Leading() {
  const team = useMaybeTeam();
  if (!team) {
    return <NotFound />;
  }
  return team.admin ? <Outlet /> : <WithoutRights id={team.id} leads />;
}

/** Somebody who does not run the team. An admin without a second factor reads what is missing. */
function WithoutRights({ id, leads = false }: { id: string; leads?: boolean }) {
  const { read } = useServices();
  const query = useQuery(read.team(id));
  return (
    <Loaded query={query}>
      {(team) => {
        if (leads && team.leads.length > 0) {
          return <Outlet />;
        }
        return team.second_factor_needed ? <FactorNeeded /> : <NotFound />;
      }}
    </Loaded>
  );
}
