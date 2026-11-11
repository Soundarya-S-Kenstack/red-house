import { useEffect, useRef } from "react";

/**
 * Scrolls back to the top whenever `key` changes.
 *
 * Posting flows swap large views in place — a wizard step, the intent chooser
 * giving way to the form, the form giving way to the published card. The
 * button that triggers the swap sits at the bottom of the outgoing view, so
 * without this the next view opens already scrolled past its heading.
 *
 * Why this doesn't just call `window.scrollTo`:
 *
 *   - `index.css` sets `html, body, #root { height: 100% }`. Depending on the
 *     box, the scroll offset can end up on `documentElement`, on `body`, or on
 *     an ancestor with its own overflow, and scrolling the wrong one is a
 *     silent no-op — the page stays where it was.
 *   - The swap happens in the same commit that mounts the new view. Scrolling
 *     synchronously can land before layout settles, so the browser restores the
 *     old offset immediately afterwards. The scroll is therefore deferred to
 *     after paint.
 *
 * So it resets every plausible scroll owner, after the next frame.
 */

/** Every element between `el` and the root that can actually scroll. */
function scrollableAncestors(el) {
  const out = [];
  let node = el?.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const { overflowY } = window.getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      out.push(node);
    }
    node = node.parentElement;
  }
  return out;
}

export function useScrollToTop(key, { behavior = "smooth" } = {}) {
  const firstRun = useRef(true);
  // Anchors the search for scrollable ancestors at the calling component.
  const anchorRef = useRef(null);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }

    let raf2 = 0;
    // Two frames: the first lets React commit the new view, the second lets
    // the browser lay it out. Scrolling before that races the restored offset.
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const opts = { top: 0, left: 0, behavior };
        window.scrollTo(opts);
        document.documentElement?.scrollTo?.(opts);
        document.body?.scrollTo?.(opts);
        for (const node of scrollableAncestors(anchorRef.current)) {
          node.scrollTo(opts);
        }
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [key, behavior]);

  // Callers may attach this to their root element to make the ancestor walk
  // exact; it works without one, just limited to the window/document owners.
  return anchorRef;
}

export default useScrollToTop;
