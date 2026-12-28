import { Select } from "./Form.tsx";

/** A list to look at one section only. */
export function SectionFilter({
  all,
  sections,
  value,
  onChange,
}: {
  /** What the empty choice shows. Leave it out where one section must be chosen. */
  all?: string;
  sections: readonly { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const rows = sections.map((row): [string, string] => [row.id, row.name]);
  return (
    <div className="max-w-xs">
      <Select
        label="Secção"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        options={all === undefined ? rows : [["", all], ...rows]}
      />
    </div>
  );
}
