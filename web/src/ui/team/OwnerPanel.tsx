import { useNavigate } from "react-router";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { useTeam } from "../session.tsx";

/** Where the owner deletes the team. */
export function OwnerPanel() {
  const { api } = useServices();
  const navigate = useNavigate();
  const team = useTeam();
  const remove = useAction(
    (form: FormData) =>
      ask(
        api.POST("/api/v1/teams/{team_id}/delete", {
          params: { path: { team_id: team.id } },
          body: { password: String(form.get("password")) },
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
      title="Apagar a equipa"
      intro="Apaga a época, as inscrições, os resultados e as partilhas de todos. Não há volta atrás."
    >
      <Form
        onSubmit={send}
        submit="Apagar a equipa"
        busy={remove.busy}
        error={remove.error}
        look="danger"
      >
        <Input
          label="A tua palavra-passe"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </Form>
    </Section>
  );
}
