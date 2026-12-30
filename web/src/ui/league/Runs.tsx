import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay, formatKm, formatMetres, formatTime } from "../../format.ts";
import { sectionKind } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, Select, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useYear, YearSwitch } from "../parts/Year.tsx";
import { useDecides, useMe, useTeam } from "../session.tsx";

type Run = Schemas["RunView"];

/** The own runs of a year. An admin of the team can look at the runs of somebody else. */
export function Runs() {
  const { read } = useServices();
  const me = useMe();
  const { id } = useTeam();
  const admin = useDecides(null);
  const year = useYear();
  const [person, setPerson] = useState(me.id);
  const members = useQuery({ ...read.members(id), enabled: admin }).data ?? [];
  const query = useQuery(read.runs(id, year, person));
  return (
    <Section
      title={admin ? "Corridas" : "As minhas corridas"}
      icon={ICONS.runs}
      actions={<YearSwitch />}
    >
      {admin ? (
        <div className="max-w-xs">
          <Select
            label="Atleta"
            icon={ICONS.name}
            value={person}
            onChange={(event) => setPerson(event.target.value)}
            options={[
              [me.id, "Eu"],
              ...members
                .filter((row) => row.user_id !== me.id)
                .map((row) => [row.user_id, row.alias] as const),
            ]}
          />
        </div>
      ) : null}
      <Loaded query={query}>
        {(rows) =>
          rows.length > 0 ? (
            <ul className="divide-y divide-line">
              {rows.map((run) => (
                <RunRow key={run.id} run={run} own={run.user_id === me.id} admin={admin} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-soft">Sem corridas em {year}.</p>
          )
        }
      </Loaded>
    </Section>
  );
}

function RunRow({ run, own, admin }: { run: Run; own: boolean; admin: boolean }) {
  const { api } = useServices();
  const team = useTeam().id;
  const remove = useAction(() =>
    ask(
      api.DELETE("/api/v1/teams/{team_id}/league/runs/{run_id}", {
        params: { path: { team_id: team, run_id: run.id } },
      }),
    ),
  );
  const name = run.race_name ?? `Treino, ${sectionKind(run.surface)}`;
  return (
    <li className="space-y-2 py-3 text-sm" aria-label={`${name}, ${formatDay(run.day)}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-ink">
            {run.race_id ? (
              <Link
                to={`/equipas/${team}/provas/${run.race_id}/resultados`}
                className="underline-offset-4 hover:underline"
              >
                {name}
              </Link>
            ) : (
              name
            )}
          </p>
          <p className="text-soft">
            {[
              formatDay(run.day),
              formatKm(run.distance_m / 1000),
              `${formatMetres(run.climb_m)} de subida`,
              formatTime(run.seconds),
              // A run from before 1.13.0 has only one time.
              ...(run.moving_seconds === null
                ? []
                : [`${formatTime(run.moving_seconds)} em movimento`]),
            ].join(" · ")}
          </p>
        </div>
        {own ? (
          <Action
            icon={ICONS.remove}
            busy={remove.busy}
            confirm="Apagar esta corrida da liga?"
            label={`Apagar ${name}, ${formatDay(run.day)}`}
            onClick={() => remove.act()}
          >
            Apagar
          </Action>
        ) : null}
      </div>
      {run.hidden_reason ? (
        <p className="text-soft">
          <Badge tone="warn">Fora das classificações</Badge> {run.hidden_reason}
        </p>
      ) : null}
      <Failure text={remove.error} />
      {admin ? <Decide run={run} name={name} /> : null}
    </li>
  );
}

/** An admin takes an impossible run out of the boards, and says why. */
function Decide({ run, name }: { run: Run; name: string }) {
  const { api } = useServices();
  const [asking, setAsking] = useState(false);
  const params = { path: { team_id: useTeam().id, run_id: run.id } };
  const hide = useAction(
    (form: FormData) =>
      ask(
        api.PUT("/api/v1/teams/{team_id}/league/runs/{run_id}/hidden", {
          params,
          body: { reason: value(form, "reason") },
        }),
      ),
    () => setAsking(false),
  );
  const show = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/league/runs/{run_id}/hidden", { params })),
  );
  if (run.hidden_reason) {
    return (
      <>
        <Failure text={show.error} />
        <Action icon={ICONS.again} look="link" busy={show.busy} onClick={() => show.act()}>
          Voltar a contar
        </Action>
      </>
    );
  }
  return asking ? (
    <Form
      icon={ICONS.remove}
      onSubmit={hide.act}
      submit="Tirar das classificações"
      busy={hide.busy}
      error={hide.error}
      look="quiet"
      extra={
        <Action look="link" onClick={() => setAsking(false)}>
          Cancelar
        </Action>
      }
    >
      <Input
        label={`Porque não conta: ${name}`}
        name="reason"
        required
        maxLength={120}
        help="O atleta lê este texto."
      />
    </Form>
  ) : (
    <Action look="link" onClick={() => setAsking(true)}>
      Não conta
    </Action>
  );
}
