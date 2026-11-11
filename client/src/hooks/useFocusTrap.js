import { useEffect, useRef } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/**
 * Traps Tab focus inside an overlay while it's open, moves focus in on open,
 * and restores it to the trigger on close. Also wires Escape.
 *
 * Without this, keyboard focus stayed on the page behind a modal/drawer — so
 * Tab walked through the backdrop content, and closing left focus nowhere.
 *
 * Returns a ref to attach to the overlay's container element.
 */
export function useFocusTrap(open, onClose) {
  const ref = useRef(null);
  const previouslyFocused = useRef(null);
  // Callers very often pass an inline `() => setX(null)` — a new function
  // identity every render. Reading onClose through a ref (instead of listing
  // it as an effect dependency) means typing in a form field no longer
  // re-runs the trap effect below and yanks focus back to the first control.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;

    previouslyFocused.current = document.activeElement;
    const node = ref.current;

    // Focus the first control inside, falling back to the container itself so
    // screen readers announce the dialog rather than staying on the page body.
    const focusFirst = () => {
      if (!node) return;
      const target = node.querySelector(FOCUSABLE) || node;
      target.focus?.({ preventScroll: true });
    };
    const raf = requestAnimationFrame(focusFirst);

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== "Tab" || !node) return;

      const items = Array.from(node.querySelectorAll(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown, true);
      previouslyFocused.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  return ref;
}
