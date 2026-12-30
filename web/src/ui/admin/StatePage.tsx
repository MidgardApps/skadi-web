import { useQuery } from "@tanstack/react-query";

import type { Schemas } from "../../api/client.ts";
import { formatMoment } from "../../format.ts";
import { adminAction, jobName } from "../../labels.ts";
import { useServices } from "../context.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Facts, Section, Wide } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";

/** Whether the service does its work, and what app admins did. */
export function StatePage() {
  const { read } = useServices();
  const state = useQuery(read.service());
  return (
    <>
      <Loaded query={state}>{(service) => <Service service={service} />}</Loaded>
      <Actions />
    </>
  );
}

function Service({ service }: { service: Schemas["ServiceState"] }) {
  return (
    <Section title="Serviço" icon={ICONS.state}>
      <Facts
        rows={[
          ["Versão do servidor", service.version],
          ["Provas no calendário", String(service.races)],
          ["Criar conta sem convite", service.registration_open ? "Sim" : "Não"],
          ["Procurar resultados nas páginas públicas", service.results_fetch ? "Sim" : "Não"],
        ]}
      />
      <Wide label="Trabalhos do servidor">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-soft">
            <tr>
              <th className="py-2 pr-4 font-medium">Trabalho</th>
              <th className="py-2 pr-4 text-right font-medium">Em espera</th>
              <th className="py-2 pr-4 text-right font-medium">Falhados</th>
              <th className="py-2 font-medium">Último feito</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {service.jobs.map((job) => (
              <tr key={job.kind}>
                <th scope="row" className="py-2 pr-4 font-medium text-ink">
                  {jobName(job.kind)}{" "}
                  {job.last_error ? (
                    <span className="block text-xs font-normal text-soft">
                      Último erro: {job.last_error}
                    </span>
                  ) : null}
                </th>
                <td className="py-2 pr-4 text-right tabular-nums">{job.waiting}</td>
                <td className="py-2 pr-4 text-right tabular-nums">
                  {job.failed > 0 ? <Badge tone="bad">{job.failed}</Badge> : 0}
                </td>
                <td className="py-2 whitespace-nowrap text-soft">
                  {job.last_done_at ? formatMoment(job.last_done_at) : "Ainda nenhum"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
    </Section>
  );
}

function Actions() {
  const { read } = useServices();
  const query = useQuery(read.actions());
  return (
    <Section
      title="O que foi feito"
      icon={ICONS.accesses}
      intro="As mudanças de quem administra a aplicação, as mais recentes primeiro."
    >
      <Loaded query={query}>
        {(rows) =>
          rows.length > 0 ? (
            <ul className="divide-y divide-line text-sm">
              {rows.map((row) => (
                <li key={`${row.at} ${row.action} ${row.user_id}`} className="py-2">
                  <p className="text-ink">
                    {adminAction(row.action)}
                    {row.user ? `: ${row.user}` : ""}
                  </p>
                  <p className="text-xs text-soft">
                    {formatMoment(row.at)}, {row.admin ?? "no servidor"}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Ainda nada foi mudado" icon={ICONS.accesses} />
          )
        }
      </Loaded>
    </Section>
  );
}
