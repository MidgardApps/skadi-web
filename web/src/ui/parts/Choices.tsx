/** A few options side by side, of which one is on. */

import type { Icon } from "./icons.ts";
import { choiceClass } from "./styles.ts";

export interface Choice<T extends string> {
  value: T;
  label: string;
  icon?: Icon;
}

export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={choiceClass(option === value)}
        >
          {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
          {text}
        </button>
      ))}
    </div>
  );
}
