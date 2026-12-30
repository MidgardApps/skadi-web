/** An admin sees that the mail of an invitation has left, and sends another one. */

import { expect, expectAccessible, test } from "./fixtures.ts";
import {
  createTeam,
  createVault,
  invite,
  linkFor,
  person,
  press,
  section,
  signUp,
} from "./people.ts";

test("an invitation says that its mail has left, and a new one ends the old link", async ({
  browser,
}) => {
  const tag = Date.now();
  const address = `convidada-${tag}@example.org`;
  const admin = await person(browser);
  await signUp(admin, `convida-${tag}@example.org`, "Ana");
  await createVault(admin);
  const home = await createTeam(admin, "Lebres do Vale");
  await invite(admin, home, address);
  const invitations = section(admin, "Por aceitar");
  // The worker sends it in a moment, and the page notices without a reload.
  await expect(invitations.getByText(/E-mail enviado, válido até/)).toBeVisible({
    timeout: 15_000,
  });
  await expectAccessible(admin, "the invitations of a team");
  const old = await linkFor(admin.request, address, "convite");

  const again = admin.waitForResponse(
    (answer) => answer.request().method() === "POST" && answer.url().endsWith("/invitations"),
  );
  await press(invitations, `Enviar de novo o convite de ${address}`);
  expect((await again).ok()).toBe(true);
  await expect(invitations.getByText(/E-mail enviado, válido até/)).toBeVisible({
    timeout: 15_000,
  });
  const visitor = await person(browser);
  await visitor.goto(old);
  await expect(
    visitor.getByRole("paragraph").filter({ hasText: "Este convite já não é válido" }),
  ).toBeVisible();
});
