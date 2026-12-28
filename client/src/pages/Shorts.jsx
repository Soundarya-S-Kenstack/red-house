import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronUp, Loader2, MapPin, X } from "lucide-react";
import ShortSlide from "../components/shorts/ShortSlide";
import LikersModal from "../components/shorts/LikersModal";
import ReportShortModal from "../components/shorts/ReportShortModal";
import LocationSelects from "../components/postproperty/LocationSelects";
import Modal from "../components/common/Modal";
import Button from "../components/common/Button";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { SHORT_CATEGORIES, flushViews, guestId } from "../lib/shorts";
import { useScrollLock } from "../hooks/useScrollLock";
import { useAuthStore } from "../store/useAuthStore";
import { useUiStore } from "../store/useUiStore";

const LOAD_AHEAD = 3;

/** One feed (a tab + location). Remounted with a new key when either changes. */
function Feed({ tab, location, firstId, muted, onToggleMute }) {
  const toast = useUiStore((s) => s.showToast);
  const openLogin = useUiStore((s) => s.openLogin);
  const isAuthed = useAuthStore((s) => s.isAuthed);

  const [items, setItems] = useState([]);
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [likersOf, setLikersOf] = useState(null); // id of the short whose likes are listed
  const [reporting, setReporting] = useState(null); // id of the short being reported
  const scroller = useRef(null);
  const cursor = useRef(null);
  const ended = useRef(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current || ended.current) return;
    busy.current = true;
    const page = () => api.get("/shorts", {
          viewer: guestId(), cursor: cursor.current, category: tab === "all" ? "" : tab,
          area: location.areaId, locality: location.areaId ? "" : location.locality, city: location.cityId, district: location.cityId ? "" : location.districtId,
        });
    try {
      // A shared link opens on its own short, followed by the normal feed.
      const [first, data] = await Promise.all([
        firstId && !cursor.current ? api.get(`/shorts/${firstId}`).catch(() => null) : null,
        // After an expired session the token is cleared, so this retry is as a guest.
        page().catch((e) => { if (e.status === 401) return page(); throw e; }),
      ]);
      if (firstId && !cursor.current && !first) toast("That short is no longer available", "warning");
      cursor.current = data.nextCursor;
      ended.current = !data.nextCursor;
      setItems((list) => {
        const seen = new Set(list.map((s) => s.id));
        return [...list, ...[first, ...data.items].filter((s) => s && !seen.has(s.id) && seen.add(s.id))];
      });
      setStatus("ready");
    } catch {
      setStatus((s) => (s === "ready" ? s : "error")); // later pages retry on the next swipe
    } finally {
      busy.current = false;
    }
  }, [tab, location.areaId, location.locality, location.cityId, location.districtId, firstId, toast]);

  useEffect(() => {
    if (status !== "error" && items.length - active <= LOAD_AHEAD) load();
  }, [active, items.length, status, load]);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return undefined;
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(Number(e.target.dataset.index)); }),
      { root, threshold: 0.6 }
    );
    root.querySelectorAll("[data-index]").forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, [items.length]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") setTimeout(flushViews); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); setTimeout(flushViews); };
  }, []);

  const go = useCallback((step) => {
    scroller.current?.querySelector(`[data-index="${active + step}"]`)?.scrollIntoView({ behavior: "smooth" });
  }, [active]);

  useEffect(() => {
    if (reporting) return undefined;
    const onKey = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('[role="dialog"]')) return;
      const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (step) { e.preventDefault(); go(step); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, reporting]);

  const patch = (id, fn) => setItems((list) => list.map((s) => (s.id === id ? { ...s, ...fn(s) } : s)));

  // Shown at once and undone if the server refuses.
  const toggleLike = async (short) => {
    if (!isAuthed) { openLogin(null, `/shorts/${short.id}`); return; }
    const on = !short.liked;
    const apply = (value) => patch(short.id, (s) => ({
      liked: value,
      counts: { ...s.counts, likes: Math.max(0, s.counts.likes + (value ? 1 : -1)) },
    }));
    apply(on);
    try {
      await (on ? api.post : api.delete)(`/shorts/${short.id}/like`);
    } catch (e) {
      apply(!on);
      toast(e.message, "danger");
    }
  };

  const reported = reporting && items.find((s) => s.id === reporting);

  if (!items.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center text-white">
        {status === "loading" && <Loader2 className="h-9 w-9 animate-spin" aria-label="Loading" />}
        {status === "error" && (
          <>
            <p>Couldn&apos;t load shorts. Check your connection.</p>
            <Button variant="outline" onClick={() => { setStatus("loading"); load(); }}>Try again</Button>
          </>
        )}
        {status === "ready" && <p>No shorts here yet. Try another category or location.</p>}
      </div>
    );
  }

  return (
    <>
      <div ref={scroller} className="no-scrollbar h-full snap-y snap-mandatory overflow-y-scroll overscroll-contain">
        {items.map((s, i) => (
          <section key={s.id} data-index={i} aria-label={s.title || "Short"} className="h-full snap-start snap-always sm:py-3">
            <ShortSlide
              short={s} active={i === active} mounted={Math.abs(i - active) <= 1}
              preload={i >= active ? "auto" : "metadata"} muted={muted} onToggleMute={onToggleMute}
              onLike={() => toggleLike(s)}
              onShowLikes={() => (isAuthed ? setLikersOf(s.id) : openLogin(null, `/shorts/${s.id}`))}
              onReport={() => (isAuthed ? setReporting(s.id) : openLogin(null, `/shorts/${s.id}`))}
            />
          </section>
        ))}
      </div>
      <div className="absolute right-6 top-1/2 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
        <button type="button" aria-label="Previous short" disabled={active === 0} onClick={() => go(-1)} className="rounded-full bg-white/15 p-3 text-white hover:bg-white/25 disabled:opacity-30"><ChevronUp /></button>
        <button type="button" aria-label="Next short" disabled={active >= items.length - 1} onClick={() => go(1)} className="rounded-full bg-white/15 p-3 text-white hover:bg-white/25 disabled:opacity-30"><ChevronDown /></button>
      </div>
      {likersOf && <LikersModal shortId={likersOf} onClose={() => setLikersOf(null)} />}
      {reported && <ReportShortModal short={reported} onClose={() => setReporting(null)} />}
    </>
  );
}

export default function Shorts() {
  const { publicId } = useParams();
  const navigate = useNavigate();
  const isAuthed = useAuthStore((s) => s.isAuthed);
  const [tab, setTab] = useState("all");
  const [location, setLocation] = useState({});
  const [draft, setDraft] = useState(null); // location being picked; null = closed
  // Browsers only autoplay muted video, so sound starts off.
  const [muted, setMuted] = useState(true);
  useScrollLock(true);

  // "Andimadam, Ariyalur": smallest place first; a city can share its district's name.
  const place = [...new Set([location.locality, location.city, location.district].filter(Boolean))].join(", ");
  const tabs = [{ value: "all", tab: "All", tabTa: "அனைத்தும்" }, ...SHORT_CATEGORIES];

  return (
    <div className="fixed inset-0 z-40 bg-black">
      <h1 className="sr-only">Red House Shorts</h1>
      <Feed
        key={`${publicId || ""}|${tab}|${location.districtId || ""}|${location.cityId || ""}|${location.areaId || ""}|${location.locality || ""}|${isAuthed}`}
        tab={tab} location={location} muted={muted} onToggleMute={() => setMuted((m) => !m)}
        firstId={tab === "all" && !location.districtId ? publicId : null}
      />
      <div className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 to-transparent p-3">
        <div className="flex items-center gap-2">
        {/* A shared link has no page to go back to. */}
        <button type="button" aria-label="Back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))} className="shrink-0 rounded-full bg-black/40 p-2 text-white"><ArrowLeft className="h-5 w-5" /></button>
        <div className="no-scrollbar flex flex-1 gap-2 overflow-x-auto" role="group" aria-label="Category">
          {tabs.map((t) => (
            <button
              key={t.value} type="button" onClick={() => setTab(t.value)} aria-pressed={tab === t.value}
              className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold", tab === t.value ? "bg-white text-ink" : "bg-black/40 text-white")}
            >
              {t.tab} <span lang="ta" className="font-medium opacity-80">{t.tabTa}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setDraft(location)} aria-label="Choose location" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/40 px-3 py-1.5 text-sm font-semibold text-white">
          <MapPin className="h-4 w-4 shrink-0" /><span className="hidden sm:inline">Location</span>
        </button>
        </div>
        {place && (
          <div className="mx-auto mt-2 flex w-fit max-w-full items-center rounded-full bg-white text-sm font-semibold text-ink">
            <button type="button" onClick={() => setDraft(location)} aria-label={`Location: ${place}. Change`} className="flex min-w-0 items-center gap-1.5 py-1.5 pl-3">
              <MapPin className="h-4 w-4 shrink-0 text-red-600" /><span className="truncate">{place}</span>
            </button>
            <button type="button" onClick={() => setLocation({})} aria-label="Clear location" className="shrink-0 py-2 pl-2 pr-3"><X className="h-4 w-4" /></button>
          </div>
        )}
      </div>
      <Link to="/" className="absolute bottom-6 left-6 hidden text-sm font-semibold text-white/70 hover:text-white lg:block">Red House home</Link>

      <Modal open={Boolean(draft)} onClose={() => setDraft(null)} title="Location · லொகேஷன்" size="sm">
        {/* Tall enough for the Area list to open inside the popup. */}
        <div className="min-h-[30rem]">
          {draft && <LocationSelects value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} bilingual />}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => { setLocation({}); setDraft(null); }}>Everywhere</Button>
          <Button onClick={() => { setLocation(draft); setDraft(null); }}>Show</Button>
        </div>
      </Modal>
    </div>
  );
}
