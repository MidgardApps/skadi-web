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
import { useParam } from "../parts/useParam.ts";
import { sectionOf, useDecides, useLeads, useTeam } from "../session.tsx";
import { activeDistances } from "./Distances.tsx";

type Race = Schemas["RaceView"];
type Terms = Schemas["Terms"];
type Entry = Schemas["SeasonRace"];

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
export function TermsPanel({ race, entry }: { race: Race; entry: Entry | null }) {
  const starts = useLeads().length > 0;
  const decides = useDecides(sectionOf(entry));
  if (!entry) {
    return decides || starts ? <Decision key="new" race={race} entry={null} /> : null;
  }
  return (
    <>
      {decides ? (
        <Decision key={entry.entry_id} race={race} entry={entry} />
      ) : (
        <Notes text={entry.terms.notes} />
      )}
      <AlsoFor key={`also-${entry.entries.length}`} race={race} entry={entry} />
    </>
  );
}

/** The sections that this account decides for. */
function useOwnSections() {
  const { read } = useServices();
  const team = useTeam();
  const leads = useLeads();
  const { data = [], isPending } = useQuery(read.sections(team.id));
  return { own: data.filter((row) => team.admin || leads.includes(row.id)), isPending };
}

/** The form waits for the sections, so nobody sends a decision without theirs. */
function Decision({ race, entry }: { race: Race; entry: Entry | null }) {
  const { admin } = useTeam();
  const { own, isPending } = useOwnSections();
  // A race is for the whole team or for some sections, and each section has one place.
  const others = (entry?.entries ?? []).filter((row) => row.id !== entry?.entry_id);
  const free = own.filter((row) => others.every((other) => other.section_id !== row.id));
  return isPending ? null : (
    <TermsForm
      race={race}
      entry={entry}
      sections={free}
      everybody={admin && others.length === 0}
      title="Decisão da equipa"
      intro={entry ? undefined : "Escolhe a prova para a época, ou põe-na à votação."}
    />
  );
}

/** Another section can go to the same race, with a decision of its own. */
function AlsoFor({ race, entry }: { race: Race; entry: Entry }) {
  const [adding, setAdding] = useState(false);
  const [, choose] = useParam("seccao");
  const { own } = useOwnSections();
  const free = own.filter((row) => entry.entries.every((other) => other.section_id !== row.id));
  if (sectionOf(entry) === null || free.length === 0) {
    return null;
  }
  return adding ? (
    <TermsForm
      race={race}
      entry={null}
      sections={free}
      everybody={false}
      title="Escolher também para outra secção"
      intro="Cada secção tem o seu prazo, a sua comparticipação e as suas inscrições. Uma pessoa vai só por uma delas."
      onAdded={(made) => {
        setAdding(false);
        choose(made.terms.section_id ?? "");
      }}
      onCancel={() => setAdding(false)}
    />
  ) : (
    <Action icon={ICONS.add} onClick={() => setAdding(true)}>
      {free.length === 1
        ? `Escolher também para ${free[0]!.name}`
        : "Escolher também para outra secção"}
    </Action>
  );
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

interface TermsFormProps {
  race: Race;
  /** Empty for a new decision. */
  entry: Entry | null;
  sections: readonly Schemas["SectionView"][];
  /** Whether the race can be for the whole team. */
  everybody: boolean;
  title: string;
  intro: string | undefined;
  /** Set to add a place next to the ones that are there. */
  onAdded?: (made: Entry) => void;
  onCancel?: () => void;
}

/** Store the decision: change the place that the page shows, or add one. */
function useSave({ race, entry, onAdded }: TermsFormProps) {
  const { api } = useServices();
  const teamId = useTeam().id;
  return useAction(
    (form: FormData) => {
      const body = readTerms(form);
      return ask(
        onAdded
          ? api.POST("/api/v1/teams/{team_id}/season", {
              params: { path: { team_id: teamId } },
              body: { ...body, race_id: race.id },
            })
          : api.PUT("/api/v1/teams/{team_id}/season/{race_id}", {
              params: {
                path: { team_id: teamId, race_id: race.id },
                query: { entry_id: entry?.entry_id },
              },
              body,
            }),
      );
    },
    (made) => onAdded?.(made),
  );
}

/** What stands next to the button of the form. */
function Beside({ entry, onCancel }: Pick<TermsFormProps, "entry" | "onCancel">) {
  if (entry) {
    return <Remove entry={entry} />;
  }
  return onCancel ? <Action onClick={onCancel}>Cancelar</Action> : null;
}

function TermsForm(props: TermsFormProps) {
  const { race, entry, sections, everybody, title, intro, onCancel } = props;
  const terms = entry?.terms ?? null;
  const suggested = suggestedDeadline(race);
  const known = terms ?? { ...NOTHING, deadline: suggested.deadline };
  const save = useSave(props);
  return (
    <Section title={title} icon={ICONS.manage} intro={intro}>
      <Form
        onSubmit={save.act}
        submit={terms ? "Guardar" : "Juntar à época"}
        icon={terms ? ICONS.save : ICONS.add}
        busy={save.busy}
        error={save.error}
        extra={<Beside entry={entry} onCancel={onCancel} />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SectionChoice rows={sections} everybody={everybody} chosen={known.section_id} />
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
  everybody,
  chosen,
}: {
  rows: readonly Schemas["SectionView"][];
  everybody: boolean;
  chosen: string | null;
}) {
  const [param] = useParam("seccao");
  // A new decision starts with the section of the list that led here.
  const known = chosen ?? (rows.some((row) => row.id === param) ? param : "");
  const whole: [string, string][] = everybody ? [["", "Toda a equipa"]] : [];
  return rows.length > 0 ? (
    <Select
      label="Secção"
      name="section_id"
      defaultValue={known}
      options={[...whole, ...rows.map((row): [string, string] => [row.id, row.name])]}
    />
  ) : null;
}

function Remove({ entry }: { entry: Entry }) {
  const { api } = useServices();
  const params = {
    path: { team_id: useTeam().id, race_id: entry.race_id },
    query: { entry_id: entry.entry_id },
  };
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/season/{race_id}", { params })),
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
