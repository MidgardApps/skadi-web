import { SOURCE_URL } from "../../source.ts";

/** The link to the source code. It shows before the login too, because those pages also run the program. */
export function Footer() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-28 text-xs text-soft md:pb-6">
      <a
        href={SOURCE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-6 items-center text-link underline"
      >
        Código-fonte (AGPL-3.0)
      </a>
    </footer>
  );
}
