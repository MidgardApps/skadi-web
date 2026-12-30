import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { raceYears } from "../../dateParts.ts";
import { withClimb } from "../../climb.ts";
import { formatMoment, fromLocalInput, toLocalInput, today } from "../../format.ts";
import { options, STAGES } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { DateField } from "../parts/DateField.tsx";
import { Action, Check, Form, Input, numeric, Select, TextArea, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Failure } from "../parts/States.tsx";
import { sectionOf, useDecides, useLeads, useTeam } from "../session.tsx";
import { activeDistances } from "./Distances.tsx";

type Race = Schemas["RaceView"];
type Terms = Schemas["Terms"];

// "all" is only a choice of this form. The API gets 100 percent.
const SUBSIDIES: [string, string][] = [
  ["all", "A equipa paga tudo"],
  ["percent", "Percentagem do preço"],
  ["cap", "Valor fixo, no máximo"],
  ["none", "O atleta paga tudo"],
];
const DAY = 86_400_000;

const NOTHING: Terms = {
  stage: "selected",
  deadline: null,
  distance_ids: [],
  subsidy_kind: "percent",
  subsidy_value: 100,
  priority: 0,
  quality: 0,
  notes: "",
  section_id: null,
};

/** What the team decided about a race. Its admins and those of the section can change it. */
export function TermsPanel({ race, entry }: { race: Race; entry: Schemas["SeasonRace"] | null }) {
  const starts = useLeads().length > 0;
  const decides = useDecides(sectionOf(entry));
  if (decides || (!entry && starts)) {
    return <Decision key={entry ? "known" : "new"} race={race} terms={entry?.terms ?? null} />;
  }
  return entry ? <Notes text={entry.terms.notes} /> : null;
}

/** The form waits for the sections, so nobody sends a decision without theirs. */
function Decision({ race, terms }: { race: Race; terms: Terms | null }) {
  const { read } = useServices();
  const { data = [], isPending } = useQuery(read.sections(useTeam().id));
  return isPending ? null : <TermsForm race={race} terms={terms} sections={data} />;
}

function Notes({ text }: { text: string }) {
  return text ? (
    <Section icon={ICONS.accesses} title="Notas da equipa">
      <p className="text-sm break-words whitespace-pre-line text-ink">{text}</p>
    </Section>
  ) : null;
}

/** Read the subsidy. People write euros, and the API wants cents. */
function subsidy(form: FormData): Pick<Terms, "subsidy_kind" | "subsidy_value"> {
  const kind = value(form, "subsidy_kind");
  if (kind === "all") {
    return { subsidy_kind: "percent", subsidy_value: 100 };
  }
  const amount = numeric(form, "subsidy_value") ?? 0;
  return {
    subsidy_kind: kind,
    subsidy_value: kind === "none" ? 0 : Math.round(kind === "cap" ? amount * 100 : amount),
  };
}

function readTerms(form: FormData): Schemas["TermsBody"] {
  return {
    stage: value(form, "stage"),
    deadline: fromLocalInput(value(form, "deadline")),
    distance_ids: form.getAll("distance_ids").map(String),
    ...subsidy(form),
    notes: value(form, "notes"),
    // Without sections there is no such field, and the API keeps what it has.
    ...(form.has("section_id") ? { section_id: value(form, "section_id") || null } : {}),
  } as Schemas["TermsBody"];
}

/** Suggest a deadline two days before the race stops taking sign-ups, and say where it comes from. */
function suggestedDeadline(race: Race): { deadline: string | null; why: string } {
  const ends = (race.facts.enrollment_windows ?? []).map((item) => Date.parse(item.closes_at));
  if (ends.length === 0) {
    return { deadline: null, why: "A data de fecho ainda não é conhecida." };
  }
  // The API takes no deadline after the race.
  const close = Math.min(Math.max(...ends), Date.parse(race.facts.start_date) + DAY);
  const closes = formatMoment(new Date(close).toISOString());
  if (close - 2 * DAY <= Date.now()) {
    const verb = close > Date.now() ? "fecham" : "fecharam";
    return { deadline: null, why: `As inscrições da prova ${verb} a ${closes}.` };
  }
  return {
    deadline: new Date(close - 2 * DAY).toISOString(),
    why: `Dois dias antes de as inscrições da prova fecharem, a ${closes}.`,
  };
}

function TermsForm({
  race,
  terms,
  sections,
}: {
  race: Race;
  terms: Terms | null;
  sections: readonly Schemas["SectionView"][];
}) {
  const { api } = useServices();
  const path = { team_id: useTeam().id, race_id: race.id };
  const suggested = suggestedDeadline(race);
  const known = terms ?? { ...NOTHING, deadline: suggested.deadline };
  const save = useAction((form: FormData) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/season/{race_id}", {
        params: { path },
        body: readTerms(form),
      }),
    ),
  );
  return (
    <Section
      title="Decisão da equipa"
      icon={ICONS.manage}
      intro={terms ? undefined : "Escolhe a prova para a época, ou põe-na à votação."}
    >
      <Form
        onSubmit={save.act}
        submit={terms ? "Guardar" : "Juntar à época"}
        icon={terms ? ICONS.save : ICONS.add}
        busy={save.busy}
        error={save.error}
        extra={terms ? <Remove path={path} /> : null}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SectionChoice rows={sections} chosen={known.section_id} />
          <Select
            label="Estado"
            name="stage"
            defaultValue={known.stage}
            options={options(STAGES)}
          />
          <DateField
            label="Prazo da equipa"
            name="deadline"
            years={raceYears(Number(today().slice(0, 4)))}
            withTime
            defaultValue={known.deadline ? toLocalInput(known.deadline) : ""}
            help={known.deadline === suggested.deadline ? suggested.why : undefined}
          />
          <Subsidy terms={known} />
        </div>
        <DistanceChoice race={race} chosen={known.distance_ids} />
        <TextArea
          label="Notas para a equipa"
          name="notes"
          maxLength={2000}
          defaultValue={known.notes}
        />
      </Form>
    </Section>
  );
}

/** Who the race is for. An admin of a section can only choose their own. */
function SectionChoice({
  rows,
  chosen,
}: {
  rows: readonly Schemas["SectionView"][];
  chosen: string | null;
}) {
  const team = useTeam();
  const leads = useLeads();
  const own = rows.filter((row) => team.admin || leads.includes(row.id));
  const everybody: [string, string][] = team.admin ? [["", "Toda a equipa"]] : [];
  return own.length > 0 ? (
    <Select
      label="Secção"
      name="section_id"
      defaultValue={chosen ?? ""}
      options={[...everybody, ...own.map((row): [string, string] => [row.id, row.name])]}
    />
  ) : null;
}

function Remove({ path }: { path: { team_id: string; race_id: string } }) {
  const { api } = useServices();
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/season/{race_id}", { params: { path } })),
  );
  return (
    <>
      <Action
        look="danger"
        icon={ICONS.remove}
        busy={remove.busy}
        confirm="Tirar esta prova da época?"
        onClick={() => remove.act()}
      >
        Tirar da época
      </Action>
      <Failure text={remove.error} />
    </>
  );
}

function Subsidy({ terms }: { terms: Terms }) {
  const { subsidy_kind: stored, subsidy_value: amount } = terms;
  const first = stored === "percent" && amount === 100 ? "all" : stored;
  const [kind, setKind] = useState(first);
  const cap = kind === "cap";
  // The number of another choice, such as 100 percent, would be wrong in euros.
  const known = kind === first ? (cap ? amount / 100 : amount) : "";
  return (
    <>
      <Select
        label="Comparticipação"
        name="subsidy_kind"
        value={kind}
        onChange={(event) => setKind(event.target.value)}
        options={SUBSIDIES}
      />
      {kind === "none" || kind === "all" ? null : (
        <Input
          key={kind}
          label={cap ? "Valor por atleta, em euros" : "Percentagem"}
          name="subsidy_value"
          inputMode="decimal"
          required
          defaultValue={known}
        />
      )}
    </>
  );
}

function DistanceChoice({ race, chosen }: { race: Race; chosen: readonly string[] }) {
  const distances = activeDistances(race);
  return distances.length > 1 ? (
    <fieldset>
      <legend className="text-sm font-medium text-ink">Distâncias da equipa</legend>
      <p className="text-xs text-soft">Sem nenhuma marcada, valem todas.</p>
      <div className="grid sm:grid-cols-2">
        {distances.map((item) => (
          <Check
            key={item.id}
            label={withClimb(item.name, item.elevation_gain_m, race.facts.event_type)}
            name="distance_ids"
            value={item.id}
            defaultChecked={chosen.includes(item.id)}
          />
        ))}
      </div>
    </fieldset>
  ) : null;
}
