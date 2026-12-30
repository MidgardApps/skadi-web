import { SlidersHorizontal } from "lucide-react";
import { Link } from "react-router";

import { formatNumber } from "../../format.ts";
import { weightsOf, withWeights, type Scoring } from "../../ranking.ts";
import { Action } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Fold } from "../parts/Page.tsx";
import { Failure } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { useSaveScoring } from "./saveScoring.ts";

interface Props {
  /** The section that ranks, or nothing for the whole team. */
  section: string | undefined;
  scoring: Scoring;
  weights: readonly number[];
  onChange: (next: number[]) => void;
}

/** Try other weights. The list follows at once, and nothing is stored before saving. */
export function WeightSliders({ section, scoring, weights, onChange }: Props) {
  const id = useTeam().id;
  const save = useSaveScoring(section);
  const saved = weightsOf(scoring);
  const changed = weights.some((weight, index) => weight !== saved[index]);
  return (
    <Fold
      title={
        <>
          <SlidersHorizontal aria-hidden="true" className="size-4" />E se…?
        </>
      }
    >
      <div className="space-y-4 pt-3">
        <p className="text-sm text-soft">
          Muda o peso de cada critério e vê a lista mudar.{" "}
          <Link
            to={`/equipas/${id}/gerir/criterios${section ? `?seccao=${section}` : ""}`}
            className="font-semibold text-link underline"
          >
            Ver os critérios
          </Link>
        </p>
        {scoring.criteria.map((rule, index) => (
          <label key={rule.id} className="block space-y-1 text-sm">
            <span className="flex justify-between text-ink">
              <span>{rule.label}</span>
              <span className="font-semibold tabular-nums">
                {formatNumber(weights[index] ?? 0)}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={weights[index] ?? 0}
              onChange={(event) =>
                onChange(
                  weights.map((weight, at) => (at === index ? Number(event.target.value) : weight)),
                )
              }
              className="h-8 w-full"
            />
          </label>
        ))}
        <Failure text={save.error} />
        {changed ? (
          <div className="flex flex-wrap gap-2">
            <Action
              look="main"
              icon={ICONS.save}
              busy={save.busy}
              onClick={() => save.act(withWeights(scoring, weights))}
            >
              Guardar pesos
            </Action>
            <Action icon={ICONS.again} onClick={() => onChange(saved)}>
              Repor
            </Action>
          </div>
        ) : null}
      </div>
    </Fold>
  );
}
