/** Links between the parts of one place, such as the vault. */

import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router";

import type { Icon } from "./icons.ts";

export interface Tab {
  to: string;
  label: string;
  icon: Icon;
}

/** A row of tabs. On a phone it scrolls sideways, and the open tab stays in sight. */
export function Tabs({
  label,
  tabs,
  exact,
}: {
  label: string;
  tabs: readonly Tab[];
  /** The tab whose address is also the start of the others. */
  exact?: string;
}) {
  const bar = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    const showOpen = () => {
      const open = bar.current?.querySelector<HTMLElement>("[aria-current=page]");
      if (bar.current && open) {
        const middle = open.offsetLeft - bar.current.offsetLeft + open.offsetWidth / 2;
        bar.current.scrollLeft = middle - bar.current.clientWidth / 2;
      }
    };
    showOpen();
    // A phone that turns has another width.
    window.addEventListener("resize", showOpen);
    return () => window.removeEventListener("resize", showOpen);
  }, [pathname]);
  return (
    <nav ref={bar} aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(({ to, label: name, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === exact}
          className="inline-flex min-h-11 items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-soft hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent"
        >
          <Icon aria-hidden="true" className="size-4" />
          {name}
        </NavLink>
      ))}
    </nav>
  );
}
