/**
 * Return the page of a race, or a page below it. With a section it opens on the place of that section in
 * the season.
 */
export function racePage(
  teamId: string,
  raceId: string,
  sectionId?: string | null,
  below: "" | "/inscricoes" = "",
): string {
  const page = `/equipas/${teamId}/provas/${raceId}${below}`;
  return sectionId ? `${page}?seccao=${sectionId}` : page;
}

/** Return an address from outside only when it is a web page. Everything else is left out. */
export function safeHref(raw: string | null | undefined): string | null {
  const parsed = URL.canParse(raw?.trim() ?? "") ? new URL(raw!.trim()) : null;
  return parsed && ["http:", "https:"].includes(parsed.protocol) ? parsed.href : null;
}
