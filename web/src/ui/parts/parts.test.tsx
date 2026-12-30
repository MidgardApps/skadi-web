import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

import { chooseDate, control, dateOf, fill } from "../../test/app.tsx";
import { Chips } from "./Chips.tsx";
import { DateField } from "./DateField.tsx";
import { FilePicker } from "./FilePicker.tsx";

afterEach(cleanup);

const YEARS = ["2026", "2027", "2028"];

test("a date is chosen as year, month, and day, and the form gets only a whole one", () => {
  render(<DateField label="Data" name="day" years={YEARS} />);
  assert.equal(control("Data: mês").disabled, true);
  assert.equal(control("Data: dia").disabled, true);
  // Nothing is required before somebody starts.
  assert.equal(control("Data: ano").required, false);
  fill({ "Data: ano": "2027" });
  assert.equal(control("Data: mês").required, true);
  fill({ "Data: mês": "03" });
  assert.equal(dateOf("Data"), "");
  fill({ "Data: dia": "31" });
  assert.equal(dateOf("Data"), "2027-03-31");
  // April has 30 days.
  fill({ "Data: mês": "04" });
  assert.equal(dateOf("Data"), "2027-04-30");
  fill({ "Data: ano": "" });
  assert.equal(dateOf("Data"), "");
  assert.equal(control("Data: mês").value, "");
  assert.equal(control("Data: ano").required, false);
});

test("a date with an hour needs both, and a stored one shows", () => {
  render(
    <DateField
      label="Prazo"
      name="deadline"
      years={YEARS}
      withTime
      required
      defaultValue="2019-02-28T18:30"
      problem="Já passou."
    />,
  );
  assert.equal(control("Prazo: ano").value, "2019");
  assert.equal(dateOf("Prazo"), "2019-02-28T18:30");
  assert.ok(screen.getByText("Já passou."));
  chooseDate("Prazo", "2028-02-29T07:05");
  assert.equal(dateOf("Prazo"), "2028-02-29T07:05");
  assert.equal(control("Prazo: hora").required, true);
  assert.equal(control("Prazo: minuto").required, true);
});

test("the time has 24 hours in every language of the browser, and an hour alone is a whole one", () => {
  render(<DateField label="Prazo" name="deadline" years={YEARS} withTime help="Em Lisboa." />);
  assert.ok(screen.getByText("Em Lisboa."));
  assert.equal(control("Prazo: hora").disabled, true);
  fill({ "Prazo: ano": "2028" });
  fill({ "Prazo: mês": "02" });
  fill({ "Prazo: dia": "28" });
  const hours = [...control("Prazo: hora").querySelectorAll("option")].map((item) => item.value);
  assert.deepEqual([hours.length, hours[1], hours.at(-1)], [25, "00", "23"]);
  fill({ "Prazo: hora": "13" });
  assert.equal(dateOf("Prazo"), "2028-02-28T13:00");
  fill({ "Prazo: hora": "" });
  fill({ "Prazo: minuto": "45" });
  assert.equal(dateOf("Prazo"), "2028-02-28T00:45");
});

function Picker() {
  const [file, setFile] = useState<File | null>(null);
  return <FilePicker label="Lista" accept=".csv" help="Só CSV." file={file} onFile={setFile} />;
}

test("a file can be chosen, dropped, and taken off, and its name shows", () => {
  render(<Picker />);
  const input = control("Lista");
  assert.equal(input.accept, ".csv");
  assert.ok(screen.getByText("Escolhe um ficheiro, ou larga-o aqui"));
  fill({ Lista: new File(["a"], "um.csv") });
  assert.ok(screen.getByText("um.csv"));
  const area = input.parentElement!;
  fireEvent.dragOver(area);
  assert.match(area.className, /border-accent/);
  fireEvent.dragLeave(area);
  assert.doesNotMatch(area.className, /border-accent /);
  fireEvent.drop(area, { dataTransfer: { files: [new File(["b"], "dois.csv")] } });
  assert.ok(screen.getByText("dois.csv"));
  // Something else than a file, such as a text, changes nothing.
  fireEvent.drop(area, { dataTransfer: { files: [] } });
  assert.ok(screen.getByText("dois.csv"));
  fireEvent.click(screen.getByRole("button", { name: "Tirar o ficheiro dois.csv" }));
  assert.ok(screen.getByText("Escolhe um ficheiro, ou larga-o aqui"));
});

test("each filter goes alone, and no filter shows nothing", () => {
  const done: string[] = [];
  const chips = ["Porto", "Trail"].map((label) => ({
    key: label,
    label,
    onRemove: () => done.push(label),
  }));
  const clear = () => done.push("all");
  const view = render(<Chips chips={chips} onClear={clear} />);
  fireEvent.click(screen.getByRole("button", { name: "Tirar o filtro Trail" }));
  fireEvent.click(screen.getByRole("button", { name: "Limpar tudo" }));
  assert.deepEqual(done, ["Trail", "all"]);
  view.rerender(<Chips chips={[]} onClear={clear} />);
  assert.equal(screen.queryByRole("list"), null);
});
