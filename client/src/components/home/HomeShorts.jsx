import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import ShortTile from "../shorts/ShortTile";
import { api } from "../../lib/api";
import { useMediaQuery } from "../../hooks/useMediaQuery";

const COUNT = 3;
const INTERVAL_MS = 3500;
const RESUME_MS = 4000; // rest after a swipe before moving again

/**
 * The newest shorts: a row of three, or on phones a swipeable carousel that
 * advances by itself. Renders nothing until there are shorts to show.
 */
export default function HomeShorts() {
  const [items, setItems] = useState([]);
  const row = useRef(null);
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");

  useEffect(() => {
    const load = async () => {
      const { items: first, nextCursor } = await api.get("/shorts");
      if (first.length >= COUNT || !nextCursor) return first;
      // Signed in, the feed gives unseen shorts first; fill up with seen ones.
      const more = await api.get("/shorts", { cursor: nextCursor }).catch(() => null);
      const ids = new Set(first.map((s) => s.id));
      return [...first, ...(more?.items || []).filter((s) => !ids.has(s.id))];
    };
    load()
      // After an expired session the token is cleared, so this retry is as a guest.
      .catch((e) => { if (e.status === 401) return load(); throw e; })
      .then((list) => setItems(list.slice(0, COUNT)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el || still) return undefined;
    let touching = false;
    let resumeAt = 0;
    const hold = () => { touching = true; };
    const release = () => { touching = false; resumeAt = Date.now() + RESUME_MS; };
    const id = setInterval(() => {
      const max = el.scrollWidth - el.clientWidth;
      // From md up all three fit, so there is nothing to scroll.
      if (max <= 4 || touching || Date.now() < resumeAt || document.hidden || el.contains(document.activeElement)) return;
      const step = el.children[1].offsetLeft - el.children[0].offsetLeft;
      const next = (Math.round(el.scrollLeft / step) + 1) * step;
      // Scrolls the row only; scrollIntoView would drag the page here too.
      el.scrollTo({ left: el.scrollLeft >= max - 4 ? 0 : Math.min(next, max), behavior: "smooth" });
    }, INTERVAL_MS);
    el.addEventListener("touchstart", hold, { passive: true });
    el.addEventListener("touchend", release);
    el.addEventListener("touchcancel", release);
    return () => {
      clearInterval(id);
      el.removeEventListener("touchstart", hold);
      el.removeEventListener("touchend", release);
      el.removeEventListener("touchcancel", release);
    };
  }, [items.length, still]);

  if (!items.length) return null;

  return (
    <section className="py-10" aria-labelledby="home-shorts">
      <h2 id="home-shorts" className="text-2xl font-bold text-ink">Shorts</h2>
      <p className="text-sm text-ink-secondary">Quick video tours of properties, services and products</p>
      <ul ref={row} className="no-scrollbar mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto md:mx-auto md:max-w-4xl md:justify-center md:gap-5">
        {items.map((s) => (
          <ShortTile key={s.id} short={s} className="w-[68%] shrink-0 snap-center rounded-2xl sm:w-[40%] md:w-auto md:max-w-[33%] md:flex-1 md:shrink" />
        ))}
      </ul>
      <div className="mt-6 text-center">
        <Link to="/shorts" className="btn-outline btn-md inline-flex items-center gap-2">
          View all shorts
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
