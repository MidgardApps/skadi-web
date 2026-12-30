/** The pages for the whole app. They show accounts and the service, and nothing from inside a team. */

import { useQuery } from "@tanstack/react-query";
import { Outlet } from "react-router";

import { Problem } from "../../api/client.ts";
import { FactorNeeded } from "../account/FactorNeeded.tsx";
import { useServices } from "../context.tsx";
import { NotFound } from "../layout/NotFound.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page } from "../parts/Page.tsx";
import { Tabs, type Tab } from "../parts/Tabs.tsx";
import { useMe } from "../session.tsx";

const TABS: readonly Tab[] = [
  { to: "/administracao", label: "Contas", icon: ICONS.team },
  { to: "/administracao/convites", label: "Convites", icon: ICONS.mail },
  { to: "/administracao/modelos", label: "Modelos", icon: ICONS.model },
  { to: "/administracao/estado", label: "Estado", icon: ICONS.state },
];

/** Show the pages only to an app admin. The server decides, and this page only follows it. */
export function AdminFrame() {
  return useMe().app_admin ? <Inside /> : <NotFound />;
}

function Inside() {
  const { read } = useServices();
  const { error } = useQuery(read.service());
  if (error instanceof Problem && error.code === "second_factor_needed") {
    return (
      <FactorNeeded intro="Administras a aplicação. Para isso, liga o segundo fator na tua conta. Se já o ligaste, sai e entra outra vez." />
    );
  }
  return (
    <Page
      title="Administração"
      intro="As contas e o serviço. Os dados das equipas não aparecem aqui."
    >
      <Tabs label="Administração" tabs={TABS} exact="/administracao" />
      <Outlet />
    </Page>
  );
}
