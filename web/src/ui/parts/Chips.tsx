/** The filters that are on. Each one can go alone, so nobody searches for what hides a race. */

import { X } from "lucide-react";

interface Chip {
  key: string;
  label: string;
  onRemove: () => void;
}

export function Chips({ chips, onClear }: { chips: readonly Chip[]; onClear: () => void }) {
  return chips.length > 0 ? (
    <ul aria-label="Filtros ativos" className="flex flex-wrap items-center gap-2">
      {chips.map(({ key, label, onRemove }) => (
        <li key={key}>
          <button
            type="button"
            aria-label={`Tirar o filtro ${label}`}
            onClick={onRemove}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-sm font-medium text-accent hover:bg-strong"
          >
            {label}
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-9 items-center px-2 text-sm font-semibold text-link underline-offset-4 hover:underline"
        >
          Limpar tudo
        </button>
      </li>
    </ul>
  ) : null;
}
