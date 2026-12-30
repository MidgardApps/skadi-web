/** The sections of a team: the list, and one page for each of them. */

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { count, options, sectionKind, SECTIONS } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { NotFound } from "../layout/NotFound.tsx";
import { Action, Form, Input, Select, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Page, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { buttonClass, PANEL } from "../parts/styles.ts";
import { useDecides, useLeads, useMe, useTeam } from "../session.tsx";
import { KeyPanel } from "../team/KeyPanel.tsx";
import { useMembership } from "../team/membership.ts";
import { AddAdmin } from "./AddAdmin.tsx";

type TeamSection = Schemas["SectionView"];
type Person = Schemas["SectionMemberView"];

/** The sections that the account runs. An admin of the team also creates them. */
export function SectionsPage() {
  const { read } = useServices();
  const { id, admin } = useTeam();
  const leads = useLeads();
  const query = useQuery(read.sections(id));
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Secções"
      intro="Por exemplo, estrada e trail. Cada secção tem as suas pessoas, provas e critérios."
      actions={
        admin && !adding ? (
          <Action look="main" icon={ICONS.add} onClick={() => setAdding(true)}>
            Criar secção
          </Action>
        ) : null
      }
    >
      {adding ? <NewSection onClose={() => setAdding(false)} /> : null}
      <Loaded query={query}>
        {(all) => {
          const rows = all.filter((row) => admin || leads.includes(row.id));
          return rows.length > 0 ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {rows.map((row) => (
                <SectionCard key={row.id} row={row} />
              ))}
            </ul>
          ) : (
            <Empty title="A equipa ainda não tem secções" icon={ICONS.section}>
              Sem secções, as provas e os critérios são de toda a equipa.
            </Empty>
          );
        }}
      </Loaded>
    </Page>
  );
}

function SectionCard({ row }: { row: TeamSection }) {
  return (
    <li>
      <Link to={row.id} className={`${PANEL} flex items-center gap-3 p-4 hover:bg-strong`}>
        <ICONS.section aria-hidden="true" className="size-5 shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words text-ink">{row.name}</span>
          <span className="flex flex-wrap items-center gap-2 text-sm text-soft">
            <Badge>{sectionKind(row.kind)}</Badge>
            {count(row.members, "pessoa", "pessoas")}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-soft" />
      </Link>
    </li>
  );
}

function readSection(form: FormData): Schemas["SectionBody"] {
  return { name: value(form, "name"), kind: value(form, "kind") as Schemas["Kind"] };
}

function SectionFields({ row }: { row?: TeamSection }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        label="Nome da secção"
        name="name"
        defaultValue={row?.name}
        required
        maxLength={80}
        placeholder="Trail"
      />
      <Select
        label="Tipo"
        name="kind"
        defaultValue={row?.kind ?? "trail"}
        options={options(SECTIONS)}
      />
    </div>
  );
}

function NewSection({ onClose }: { onClose: () => void }) {
  const { api } = useServices();
  const navigate = useNavigate();
  const params = { path: { team_id: useTeam().id } };
  const add = useAction(
    (form: FormData) =>
      ask(api.POST("/api/v1/teams/{team_id}/sections", { params, body: readSection(form) })),
    (row) => void navigate(row.id),
  );
  return (
    <Section
      title="Secção nova"
      icon={ICONS.section}
      intro="Começa com os critérios da equipa. Depois podes mudá-los e escolher quem a administra."
    >
      <Form
        onSubmit={add.act}
        submit="Criar secção"
        icon={ICONS.save}
        busy={add.busy}
        error={add.error}
        extra={<Action onClick={onClose}>Cancelar</Action>}
      >
        <SectionFields />
      </Form>
    </Section>
  );
}

/** One section: its admins, its athletes, and what else belongs to it. */
export function SectionPage() {
  const { read } = useServices();
  const { section = "" } = useParams();
  const query = useQuery(read.sections(useTeam().id));
  const decides = useDecides(section);
  return (
    <Loaded query={query}>
      {(rows) => {
        const row = rows.find((item) => item.id === section);
        return row && decides ? <OneSection row={row} /> : <NotFound />;
      }}
    </Loaded>
  );
}

function OneSection({ row }: { row: TeamSection }) {
  const { read } = useServices();
  const team = useTeam();
  const here = `/equipas/${team.id}/gerir`;
  const people = useQuery(read.sectionMembers(team.id, row.id));
  return (
    <Page
      title={row.name}
      back={{ to: `${here}/seccoes`, label: "Secções" }}
      intro={sectionKind(row.kind)}
      actions={
        <>
          <Link to={`${here}/provas?seccao=${row.id}`} className={buttonClass("quiet")}>
            <ICONS.races aria-hidden="true" className="size-4" />
            Provas
          </Link>
          <Link to={`${here}/criterios?seccao=${row.id}`} className={buttonClass("quiet")}>
            <ICONS.criteria aria-hidden="true" className="size-4" />
            Critérios
          </Link>
          <Link to={`${here}/convites?seccao=${row.id}`} className={buttonClass("quiet")}>
            <ICONS.invitation aria-hidden="true" className="size-4" />
            Convidar
          </Link>
        </>
      }
    >
      <Loaded query={people}>
        {(rows) => (
          <>
            <Admins row={row} people={rows} />
            <Athletes row={row} people={rows} />
          </>
        )}
      </Loaded>
      <KeyPanel section={row.id} />
      {team.admin ? <Edit row={row} /> : null}
    </Page>
  );
}

interface PeopleProps {
  row: TeamSection;
  people: readonly Person[];
}

/** The people of the team who are not admins of the section yet. */
function useOthers(people: readonly Person[], keep: (person: Person) => boolean) {
  const { read } = useServices();
  const members = useQuery(read.members(useTeam().id)).data ?? [];
  const taken = new Set(people.filter(keep).map((person) => person.user_id));
  return members.filter((member) => !taken.has(member.user_id));
}

function Admins({ row, people }: PeopleProps) {
  const admins = people.filter((person) => person.role === "admin");
  const others = useOthers(people, (person) => person.role === "admin");
  const { put } = useMembership(row.id);
  return (
    <Section
      title="Administração"
      icon={ICONS.people}
      intro="Decide as provas, as inscrições e os resultados desta secção. Só abre dados pessoais quando a secção tem uma chave própria."
    >
      {admins.length > 0 ? (
        <ul className="divide-y divide-line">
          {admins.map((person) => (
            <SectionPerson key={person.user_id} row={row} person={person} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-soft">
          Ainda ninguém. Por agora decide quem administra a equipa.
        </p>
      )}
      <AddAdmin
        key={admins.length}
        people={others}
        section={row.id}
        busy={put.busy}
        error={put.error}
        onChoose={(id) => put.act({ id, role: "admin" })}
      />
    </Section>
  );
}

function Athletes({ row, people }: PeopleProps) {
  const athletes = people.filter((person) => person.role !== "admin");
  return (
    <Section title="Atletas" icon={ICONS.team}>
      {athletes.length > 0 ? (
        <ul className="divide-y divide-line">
          {athletes.map((person) => (
            <SectionPerson key={person.user_id} row={row} person={person} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-soft">Ainda ninguém.</p>
      )}
      <AddPerson key={people.length} row={row} people={people} />
    </Section>
  );
}

function SectionPerson({ row, person }: { row: TeamSection; person: Person }) {
  const { admin } = useTeam();
  const leads = person.role === "admin";
  const own = useMe().id === person.user_id;
  const { put, drop, busy, error } = useMembership(row.id);
  // Only an admin of the team, or the person, ends the rights of an admin.
  const changes = admin || own || !leads;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span className="font-medium text-ink">{person.alias}</span>
      <span className="flex flex-wrap gap-2">
        {leads && changes ? (
          <Action
            busy={busy}
            confirm={own ? "Deixas de administrar esta secção. Continuar?" : undefined}
            label={`Passar a atleta na secção: ${person.alias}`}
            onClick={() => put.act({ id: person.user_id, role: "athlete" })}
          >
            Passar a atleta
          </Action>
        ) : null}
        {changes && !own ? (
          <Action
            busy={busy}
            look="danger"
            icon={ICONS.remove}
            label={`Tirar ${person.alias} da secção`}
            onClick={() => drop.act(person.user_id)}
          >
            Tirar
          </Action>
        ) : null}
      </span>
      <Failure text={error} />
    </li>
  );
}

function AddPerson({ row, people }: PeopleProps) {
  const outside = useOthers(people, () => true);
  const { put } = useMembership(row.id);
  return outside.length > 0 ? (
    <Form
      onSubmit={(form) => put.act({ id: value(form, "user_id"), role: "athlete" })}
      submit="Juntar à secção"
      icon={ICONS.join}
      busy={put.busy}
      error={put.error}
      look="quiet"
    >
      <Select
        label="Pessoa da equipa"
        name="user_id"
        options={outside.map((member) => [member.user_id, member.alias])}
      />
    </Form>
  ) : null;
}

function Edit({ row }: { row: TeamSection }) {
  const { api } = useServices();
  const navigate = useNavigate();
  const team = useTeam().id;
  const params = { path: { team_id: team, section_id: row.id } };
  const address = "/api/v1/teams/{team_id}/sections/{section_id}";
  const save = useAction((form: FormData) =>
    ask(api.PUT(address, { params, body: readSection(form) })),
  );
  const remove = useAction(
    () => ask(api.DELETE(address, { params })),
    () => void navigate(`/equipas/${team}/gerir/seccoes`),
  );
  return (
    <Section title="Nome e tipo" icon={ICONS.edit}>
      <Form
        onSubmit={save.act}
        submit="Guardar secção"
        icon={ICONS.save}
        busy={save.busy}
        error={save.error || remove.error}
        look="quiet"
        extra={
          <Action
            look="danger"
            icon={ICONS.remove}
            busy={remove.busy}
            confirm={`Apagar a secção ${row.name}? As provas dela passam para toda a equipa.`}
            onClick={() => remove.act()}
          >
            Apagar secção
          </Action>
        }
      >
        <SectionFields row={row} />
      </Form>
    </Section>
  );
}
