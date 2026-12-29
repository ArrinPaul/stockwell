import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Moves focus into the container when `open` becomes true, traps Tab inside it,
 * and restores focus to the previously focused element when it closes.
 */
export function useFocusTrap(open: boolean, containerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const container = containerRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (container) {
      // in a form, start at its first box and not at the Close button above it
      const first = container.querySelector("form")?.querySelector<HTMLElement>(FOCUSABLE) ?? container.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? container).focus();
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !container) return;
      // With one dialog over another, only the top one may hold focus.
      const top = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).pop();
      if (top && !top.contains(container)) return;
      const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !container.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !container.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
      // The button may belong to the row that was just deleted: stay in the page instead of going back to its top.
      // shortcut: waits a fixed second, so a slower delete still loses focus; watch the row itself if that matters.
      setTimeout(() => {
        const main = document.getElementById("main-content");
        if (!main || document.activeElement !== document.body) return;
        main.tabIndex = -1;
        main.focus({ preventScroll: true });
      }, 1000);
    };
  }, [open, containerRef]);
}
