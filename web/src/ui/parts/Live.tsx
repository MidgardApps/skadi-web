/**
 * Two live regions that exist before anything is said in them, so that a screen reader announces a
 * message that appears later. A region that is created together with its text is often not read.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useLocation, useNavigationType } from "react-router";

type Say = (text: string, urgent: boolean) => void;

const SayContext = createContext<Say>(() => undefined);

/** Mount the regions, and give pages the way to speak in them. */
export function LiveRegions({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState("");
  const [urgent, setUrgent] = useState("");
  const say = useCallback<Say>((text, loud) => (loud ? setUrgent(text) : setPolite(text)), []);
  return (
    <SayContext value={say}>
      {children}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {polite}
      </div>
      <div aria-live="assertive" aria-atomic="true" className="sr-only">
        {urgent}
      </div>
    </SayContext>
  );
}

/** Say what an element shows, once, when it appears. */
export function useSayShown(element: RefObject<HTMLElement | null>, urgent: boolean): void {
  const say = useContext(SayContext);
  useEffect(() => {
    const text = element.current?.textContent ?? "";
    if (text) {
      say(text, urgent);
    }
    return () => say("", urgent);
  }, [element, say, urgent]);
}

/**
 * After a change of page, start at the top, move the focus to the content, and say the title, as a
 * reload would. Without `preventScroll` the browser puts the content at the top edge, where the bar of
 * the app hides its title and its tabs. Going back keeps the place that the browser remembers.
 */
export function useRouteFocus(): void {
  const { pathname } = useLocation();
  const isBack = useNavigationType() === "POP";
  const say = useContext(SayContext);
  const shown = useRef(pathname);
  useEffect(() => {
    // A filter in the address is no new page.
    if (shown.current === pathname) {
      return;
    }
    shown.current = pathname;
    if (!isBack) {
      window.scrollTo(0, 0);
    }
    document.getElementById("content")?.focus({ preventScroll: true });
    say(document.title, false);
  }, [pathname, isBack, say]);
}
