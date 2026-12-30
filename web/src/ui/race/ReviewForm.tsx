/** Whether a runner would come back, with a mark from 1 to 5. Neither goes without the other. */

import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, numeric, Select, TextArea, value } from "../parts/Form.tsx";
import { ICONS, type Icon } from "../parts/icons.ts";
import { choiceClass } from "../parts/styles.ts";
import { useTeam } from "../session.tsx";

export const PARTS = [
  ["course", "Percurso e marcação"],
  ["aid_stations", "Abastecimentos"],
  ["organization", "Organização"],
  ["value_for_money", "Preço e qualidade"],
] as const;

export const AGAIN: readonly { value: number; label: string; icon: Icon }[] = [
  { value: 2, label: "Sim", icon: ICONS.yes },
  { value: 1, label: "Talvez", icon: ICONS.maybe },
  { value: 0, label: "Não", icon: ICONS.no },
];

const WORDS = ["má", "fraca", "razoável", "boa", "excelente"];
const MARKS = WORDS.map((word, index) => ({ value: index + 1, label: String(index + 1), word }));

/** One question with its answers in a row. The browser refuses the form without an answer. */
function Question({
  title,
  name,
  answers,
  initial,
}: {
  title: string;
  name: string;
  answers: readonly { value: number; label: string; icon?: Icon; word?: string }[];
  initial: number | null | undefined;
}) {
  const [chosen, choose] = useState(initial ?? null);
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {answers.map(({ value: answer, label, icon: Icon, word }) => (
          <label
            key={answer}
            className={`${choiceClass(chosen === answer)} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent`}
          >
            <input
              type="radio"
              name={name}
              value={answer}
              required
              checked={chosen === answer}
              onChange={() => choose(answer)}
              className="sr-only"
            />
            {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
            {label}
            {word ? <span className="sr-only">, {word}</span> : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ReviewForm({
  raceId,
  mine,
  onDone,
}: {
  raceId: string;
  mine?: Schemas["RatingView"];
  onDone?: () => void;
}) {
  const { api } = useServices();
  const params = { params: { path: { team_id: useTeam().id, race_id: raceId } } };
  const save = useAction((form: FormData) => {
    const overall = numeric(form, "overall");
    const again = numeric(form, "again");
    if (overall === null || again === null) {
      throw new Error("Diz se voltavas e dá uma nota de 1 a 5.");
    }
    const parts = Object.fromEntries(PARTS.map(([key]) => [key, numeric(form, key)]));
    const body = { overall, again, ...parts, tips: value(form, "tips") };
    return ask(api.PUT("/api/v1/teams/{team_id}/races/{race_id}/ratings/me", { ...params, body }));
  }, onDone);
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/races/{race_id}/ratings/me", params)),
  );
  return (
    <Form
      onSubmit={save.act}
      submit="Enviar opinião"
      icon={ICONS.send}
      busy={save.busy}
      error={save.error || remove.error}
      extra={
        mine ? (
          <Action look="danger" icon={ICONS.remove} busy={remove.busy} onClick={() => remove.act()}>
            Apagar
          </Action>
        ) : null
      }
    >
      <Question title="Voltavas a esta prova?" name="again" answers={AGAIN} initial={mine?.again} />
      <Question
        title="Que nota lhe dás, de 1 a 5?"
        name="overall"
        answers={MARKS}
        initial={mine?.overall}
      />
      <details className="rounded-lg border border-line p-3">
        <summary className="text-sm font-medium text-ink">Mais pormenores, se quiseres</summary>
        <div className="space-y-4 pt-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {PARTS.map(([key, label]) => (
              <Select
                key={key}
                label={label}
                name={key}
                defaultValue={String(mine?.[key] ?? "")}
                options={[
                  ["", "Sem opinião"],
                  ...MARKS.map(
                    (mark) => [String(mark.value), `${mark.value}, ${mark.word}`] as const,
                  ),
                ]}
              />
            ))}
          </div>
          <TextArea
            label="Dicas para quem for"
            name="tips"
            maxLength={1000}
            defaultValue={mine?.tips}
          />
        </div>
      </details>
    </Form>
  );
}
