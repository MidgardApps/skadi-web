import { useNavigate } from "react-router";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Proof, useProve } from "../account/Proof.tsx";
import { Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { useTeam } from "../session.tsx";

/** Where the owner deletes the team. */
export function OwnerPanel() {
  const { api } = useServices();
  const navigate = useNavigate();
  const team = useTeam();
  const prove = useProve();
  const remove = useAction(
    async (form: FormData) =>
      ask(
        api.POST("/api/v1/teams/{team_id}/delete", {
          params: { path: { team_id: team.id } },
          body: await prove(form),
        }),
      ),
    () => void navigate("/"),
  );
  const send = (form: FormData) => {
    if (window.confirm(`Apagar a equipa ${team.name} para todas as pessoas?`)) {
      remove.act(form);
    }
  };
  return (
    <Section
      icon={ICONS.remove}
      title="Apagar a equipa"
      intro="Apaga a época, as inscrições, os resultados e as partilhas de todos. Não há volta atrás."
    >
      <Form
        icon={ICONS.remove}
        onSubmit={send}
        submit="Apagar a equipa"
        busy={remove.busy}
        error={remove.error}
        look="danger"
      >
        <Proof />
      </Form>
    </Section>
  );
}
