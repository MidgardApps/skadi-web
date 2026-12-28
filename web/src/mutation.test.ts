import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

interface Package {
  scripts: Record<string, string>;
}

const read = <T>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;

/** NODE-TEST-005: a file in no group is never measured, and nothing would say so. */
test("every file that Stryker changes is in one mutation group", () => {
  const { mutate } = read<{ mutate: string[] }>("stryker.config.json");
  const { scripts } = read<Package>("package.json");
  const all = globSync(mutate.filter((pattern) => !pattern.startsWith("!"))).filter(
    (path) => !path.endsWith(".test.ts"),
  );
  const grouped = Object.entries(scripts)
    .filter(([name]) => name.startsWith("mutation:"))
    .flatMap(([, command]) => command.split("--mutate ")[1]?.split(",") ?? []);
  assert.deepEqual(grouped.sort(), all.sort());
});
