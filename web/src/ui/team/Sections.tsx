import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { count, options, ROLES, sectionKind, SECTIONS } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, Select, value } from "../parts/Form.tsx";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useDecides, useMe, useTeam } from "../session.tsx";

type TeamSection = Schemas["SectionView"];
type Person = Schemas["SectionMemberView"];

/** The sections of the team. Admins make them, and everybody chooses where they belong. */
export function Sections() {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.sections(team.id));
  return (
    <Section
      title="Secções"
      intro="Por exemplo, estrada e trail. Quem administra uma secção decide as provas, as inscrições e os resultados dela, mas não abre os dados pessoais."
    >
      <Loaded query={query}>
        {(rows) => (
          <>
            {rows.length > 0 ? (
              <ul className="divide-y divide-line">
                {rows.map((row) => (
                  <Row key={row.id} row={row} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-soft">A equipa ainda não tem secções.</p>
            )}
            {team.admin ? <NewSection key={rows.length} /> : null}
          </>
        )}
      </Loaded>
    </Section>
  );
}

function Row({ row }: { row: TeamSection }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="space-y-3 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium break-words text-ink">
            {row.name}
            <Badge>{sectionKind(row.kind)}</Badge>
            {row.role ? <Badge tone="info">{ROLES[row.role] ?? row.role}</Badge> : null}
          </p>
          <p className="text-soft">{count(row.members, "pessoa", "pessoas")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Membership row={row} />
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Fechar" : "Ver"} as pessoas da secção ${row.name}`}
            onClick={() => setOpen(!open)}
            className="inline-flex min-h-11 items-center px-2 font-semibold text-link underline-offset-4 hover:underline"
          >
            {open ? "Fechar" : "Ver"}
          </button>
        </div>
      </div>
      {open ? <Details row={row} /> : null}
    </li>
  );
}

/** Put somebody into a section, or take them out. */
function useMembership(row: TeamSection) {
  const { api } = useServices();
  const team = useTeam();
  const path = (id: string) => ({
    params: { path: { team_id: team.id, section_id: row.id, user_id: id } },
  });
  const address = "/api/v1/teams/{team_id}/sections/{section_id}/members/{user_id}";
  const put = useAction(({ id, role }: { id: string; role: Schemas["Role"] }) =>
    ask(api.PUT(address, { ...path(id), body: { role } })),
  );
  const drop = useAction((id: string) => ask(api.DELETE(address, path(id))));
  return { put, drop, busy: put.busy || drop.busy, error: put.error || drop.error };
}

function Membership({ row }: { row: TeamSection }) {
  const me = useMe().id;
  const { put, drop, busy, error } = useMembership(row);
  return (
    <>
      {row.role ? (
        <Action
          busy={busy}
          label={`Sair da secção ${row.name}`}
          confirm={row.role === "admin" ? "Deixas de administrar esta secção. Sair?" : undefined}
          onClick={() => drop.act(me)}
        >
          Sair
        </Action>
      ) : (
        <Action
          busy={busy}
          label={`Entrar na secção ${row.name}`}
          onClick={() => put.act({ id: me, role: "athlete" })}
        >
          Entrar
        </Action>
      )}
      <Failure text={error} />
    </>
  );
}

function Details({ row }: { row: TeamSection }) {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.sectionMembers(team.id, row.id));
  const decides = useDecides(row.id);
  return (
    <div className="space-y-4 rounded-lg bg-muted p-3">
      <Loaded query={query}>
        {(people) => (
          <>
            {people.length > 0 ? (
              <ul className="divide-y divide-line">
                {people.map((person) => (
                  <SectionPerson key={person.user_id} row={row} person={person} />
                ))}
              </ul>
            ) : (
              <p className="text-soft">Ainda ninguém.</p>
            )}
            {decides ? <AddPerson key={people.length} row={row} people={people} /> : null}
          </>
        )}
      </Loaded>
      {team.admin ? <Edit row={row} /> : null}
    </div>
  );
}

function SectionPerson({ row, person }: { row: TeamSection; person: Person }) {
  const { admin } = useTeam();
  const leads = person.role === "admin";
  const other = useMe().id !== person.user_id;
  // Only an admin of the team takes an admin of the section out.
  const removes = useDecides(row.id) && other && (admin || !leads);
  const { put, drop, busy, error } = useMembership(row);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="flex flex-wrap items-center gap-2 text-ink">
        {person.alias}
        {leads ? <Badge tone="info">{ROLES.admin}</Badge> : null}
      </span>
      <span className="flex flex-wrap gap-2">
        {admin ? (
          <RoleAction
            person={person}
            busy={busy}
            onChange={(role) => put.act({ id: person.user_id, role })}
          />
        ) : null}
        {removes ? (
          <Action
            busy={busy}
            look="danger"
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

function RoleAction({
  person,
  busy,
  onChange,
}: {
  person: Person;
  busy: boolean;
  onChange: (role: Schemas["Role"]) => void;
}) {
  return person.role === "admin" ? (
    <Action
      busy={busy}
      label={`Passar a atleta na secção: ${person.alias}`}
      onClick={() => onChange("athlete")}
    >
      Passar a atleta
    </Action>
  ) : (
    <Action
      busy={busy}
      label={`Dar administração da secção a ${person.alias}`}
      onClick={() => onChange("admin")}
    >
      Dar administração
    </Action>
  );
}

function AddPerson({ row, people }: { row: TeamSection; people: readonly Person[] }) {
  const { read } = useServices();
  const members = useQuery(read.members(useTeam().id)).data ?? [];
  const { put } = useMembership(row);
  const inside = new Set(people.map((person) => person.user_id));
  const outside = members.filter((member) => !inside.has(member.user_id));
  return outside.length > 0 ? (
    <Form
      onSubmit={(form) => put.act({ id: value(form, "user_id"), role: "athlete" })}
      submit="Juntar à secção"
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

function NewSection() {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id } };
  const add = useAction((form: FormData) =>
    ask(api.POST("/api/v1/teams/{team_id}/sections", { params, body: readSection(form) })),
  );
  return (
    <Form onSubmit={add.act} submit="Criar secção" busy={add.busy} error={add.error} look="quiet">
      <SectionFields />
    </Form>
  );
}

function Edit({ row }: { row: TeamSection }) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id, section_id: row.id } };
  const address = "/api/v1/teams/{team_id}/sections/{section_id}";
  const save = useAction((form: FormData) =>
    ask(api.PUT(address, { params, body: readSection(form) })),
  );
  const remove = useAction(() => ask(api.DELETE(address, { params })));
  return (
    <Form
      onSubmit={save.act}
      submit="Guardar secção"
      busy={save.busy}
      error={save.error || remove.error}
      look="quiet"
      extra={
        <Action
          look="danger"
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
  );
}
