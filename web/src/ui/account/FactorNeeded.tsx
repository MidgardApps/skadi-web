/** What an admin sees who has no second factor yet. Until then the server treats them as an athlete. */

import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { useServices } from "../context.tsx";
import { Page } from "../parts/Page.tsx";
import { Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";

/** The page in place of one for admins. */
export function FactorNeeded({
  intro = "Administras esta equipa ou uma secção dela. Para isso, a tua conta precisa de um segundo fator.",
}: {
  intro?: string;
}) {
  return (
    <Page title="Falta o segundo fator" width="narrow" intro={intro}>
      <Link to="/perfil/segundo-fator" className={buttonClass()}>
        Ligar no perfil
      </Link>
    </Page>
  );
}

/** The same in one line, on the pages of the team that everybody sees. */
export function FactorAlert({ team }: { team: string }) {
  const { read } = useServices();
  const needed = useQuery(read.team(team)).data?.second_factor_needed ?? false;
  return needed ? (
    <Message tone="warn">
      <p>Para administrares esta equipa ou uma secção dela, liga o segundo fator.</p>
      <Link to="/perfil/segundo-fator" className="font-semibold underline">
        Ligar no perfil
      </Link>
    </Message>
  ) : null;
}
