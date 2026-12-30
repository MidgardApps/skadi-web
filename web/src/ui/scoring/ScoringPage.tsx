import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { Criterion, Scoring } from "../../ranking.ts";
import { useServices } from "../context.tsx";
import { InScope, type Scope } from "../manage/Scope.tsx";
import { Choices } from "../parts/Choices.tsx";
import { Action, Check, Form } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Page, Section } from "../parts/Page.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { NumberInput, RuleEditor } from "./RuleEditor.tsx";
import { useSaveScoring } from "./saveScoring.ts";

const PRESETS: Readonly<Record<string, string>> = {
  road: "Estrada",
  trail: "Trail",
  youth: "Jovens",
  own: "Próprias",
};

/** How the team, or one of its sections, ranks races. Every number can change. */
export function ScoringPage() {
  return (
    <Page
      title="Critérios"
      intro="Cada critério dá a cada prova uma nota de 0 a 100 %, e o peso diz quantos pontos ela vale. Só quem administra vê os critérios e a pontuação."
    >
      <InScope>{(scope) => <Criteria key={scope.id ?? ""} scope={scope} />}</InScope>
    </Page>
  );
}

function Criteria({ scope }: { scope: Scope }) {
  const { read } = useServices();
  const ranking = useQuery(read.ranking(useTeam().id, scope.id));
  const presets = useQuery(read.presets());
  return (
    <Loaded query={presets}>
      {(all) => (
        <Loaded query={ranking}>
          {({ scoring }) => <Editor saved={scoring} presets={all} scope={scope} />}
        </Loaded>
      )}
    </Loaded>
  );
}

function newRule(taken: readonly Criterion[]): Criterion {
  const numbers = taken.map((rule) => Number(/^custom-(\d+)$/.exec(rule.id)?.[1] ?? 0));
  return {
    kind: "custom",
    id: `custom-${Math.max(0, ...numbers) + 1}`,
    label: "Critério próprio",
    weight: 5,
  };
}

function Editor({ saved, presets, scope }: { saved: Scoring; presets: Scoring[]; scope: Scope }) {
  const [draft, setDraft] = useState(saved);
  // The own numbers come back when somebody only looked at a preset.
  const [own, setOwn] = useState(saved.preset === "own" ? saved : null);
  const edit = (change: Partial<Scoring>) => {
    const next: Scoring = { ...draft, preset: "own", ...change };
    setDraft(next);
    setOwn(next);
  };
  const start = (name: string) =>
    setDraft(presets.find(({ preset }) => preset === name) ?? own ?? { ...draft, preset: "own" });
  const save = useSaveScoring(scope.id);
  const { criteria } = draft;
  const whole = criteria.reduce((sum, rule) => sum + rule.weight, 0);
  return (
    <Form
      onSubmit={() => save.act(draft)}
      submit="Guardar critérios"
      icon={ICONS.save}
      busy={save.busy}
      error={save.error}
    >
      {save.done ? <Message tone="good">Critérios guardados.</Message> : null}
      <Section
        title="Ponto de partida"
        icon={ICONS.races}
        intro={`${scope.id ? "" : "Uma secção nova começa com estes critérios. "}Escolher outro substitui todas as regras. “Próprias” são os teus números.`}
      >
        <Choices
          label="Ponto de partida"
          options={Object.entries(PRESETS).map(([value, label]) => ({ value, label }))}
          value={draft.preset}
          onChange={start}
        />
      </Section>
      <Section
        title={scope.id ? `Critérios de ${scope.name}` : "Critérios da equipa"}
        icon={ICONS.criteria}
        intro={`Os pesos somam ${Math.round(whole * 10) / 10}.`}
        actions={
          <Action
            icon={ICONS.add}
            onClick={() => edit({ criteria: [...criteria, newRule(criteria)] })}
          >
            Acrescentar critério
          </Action>
        }
      >
        {criteria.map((rule) => (
          <RuleEditor
            key={rule.id}
            rule={rule}
            onChange={(next) =>
              edit({ criteria: criteria.map((old) => (old.id === rule.id ? next : old)) })
            }
            onRemove={() => edit({ criteria: criteria.filter((old) => old.id !== rule.id) })}
          />
        ))}
      </Section>
      <General draft={draft} edit={edit} />
    </Form>
  );
}

function General({ draft, edit }: { draft: Scoring; edit: (change: Partial<Scoring>) => void }) {
  return (
    <Section title="Geral" icon={ICONS.settings}>
      <Check
        label="Mostrar a pontuação em 100"
        help="Mesmo que os pesos somem outro valor."
        checked={draft.normalize !== false}
        onChange={(event) => edit({ normalize: event.target.checked })}
      />
      <div className="grid items-end gap-3 sm:grid-cols-3">
        <NumberInput
          label="Dias entre provas"
          value={draft.clash_days ?? 6}
          max={60}
          onChange={(clash_days) => edit({ clash_days })}
        />
        <NumberInput
          label="Pontos a tirar se forem mais próximas"
          value={draft.clash_penalty ?? 10}
          onChange={(clash_penalty) => edit({ clash_penalty })}
        />
        <NumberInput
          label="Nota quando faltam dados"
          unit="percent"
          value={draft.unknown ?? 0.3}
          onChange={(unknown) => edit({ unknown })}
        />
      </div>
    </Section>
  );
}
