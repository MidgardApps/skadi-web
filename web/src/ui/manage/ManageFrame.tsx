/** The pages that run a team. An admin of a section gets those that work for one section. */

import { Outlet } from "react-router";

import { ICONS } from "../parts/icons.ts";
import { Tabs, type Tab } from "../parts/Tabs.tsx";
import { useTeam } from "../session.tsx";

interface Place extends Tab {
  /** Only for the admins of the whole team. */
  team?: boolean;
}

const PLACES: readonly Place[] = [
  { to: "provas", label: "Provas", icon: ICONS.races },
  { to: "criterios", label: "Critérios", icon: ICONS.criteria },
  { to: "seccoes", label: "Secções", icon: ICONS.section },
  { to: "pessoas", label: "Pessoas", icon: ICONS.people, team: true },
  { to: "convites", label: "Convites", icon: ICONS.invitation },
  { to: "orcamento", label: "Orçamento", icon: ICONS.budget },
  { to: "reembolsos", label: "Reembolsos", icon: ICONS.refund, team: true },
  { to: "historico", label: "Histórico", icon: ICONS.history, team: true },
  { to: "definicoes", label: "Definições", icon: ICONS.settings, team: true },
];

export function ManageFrame() {
  const { id, admin } = useTeam();
  const tabs = PLACES.filter((place) => admin || !place.team).map((place) => ({
    ...place,
    to: `/equipas/${id}/gerir/${place.to}`,
  }));
  return (
    <>
      <div className="mx-auto w-full max-w-6xl px-4 pt-3">
        <Tabs label="Gerir a equipa" tabs={tabs} />
      </div>
      <Outlet />
    </>
  );
}
