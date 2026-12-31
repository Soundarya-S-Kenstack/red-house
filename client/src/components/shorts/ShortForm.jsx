import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Video } from "lucide-react";
import Button from "../common/Button";
import Input from "../common/Input";
import SearchableSelect from "../common/SearchableSelect";
import LocationSelects from "../postproperty/LocationSelects";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { listingKindLabel } from "../../lib/format";
import { compressVideo, MAX_SHORT_SECONDS } from "../../lib/compressVideo";
import { SHORT_CATEGORIES, listingCategory, uploadShortFile } from "../../lib/shorts";
import { useUiStore } from "../../store/useUiStore";

const CAPTION_MAX = 2200;
// Compressing takes most of the wait, so it fills this much of the one progress bar.
const COMPRESS_SHARE = 0.7;
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Compresses and uploads as soon as a video is picked, while the partner fills in the rest. */
function VideoPicker({ onReady, onReset }) {
  const [state, setState] = useState({ step: "idle" }); // idle | uploading | done | error
  const job = useRef(null);
  useEffect(() => () => job.current?.abort(), []);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    job.current?.abort();
    const ac = new AbortController();
    job.current = ac;
    const update = (s) => { if (!ac.signal.aborted) setState(s); };
    onReset();
    // Partners see one "Uploading" bar for both steps. It never moves back, even
    // when compressing has to start over with other settings.
    let shown = 0;
    const progress = (fraction) => {
      shown = Math.max(shown, fraction);
      update({ step: "uploading", progress: shown });
    };
    progress(0);
    try {
      const v = await compressVideo(file, { signal: ac.signal, onProgress: (p) => progress(p * COMPRESS_SHARE) });
      progress(COMPRESS_SHARE);
      const [video, cover] = await Promise.all([
        uploadShortFile(v.file, { signal: ac.signal, onProgress: (p) => progress(COMPRESS_SHARE + p * (1 - COMPRESS_SHARE)) }),
        // A short without a cover still works; don't lose the video over it.
        v.thumbnail ? uploadShortFile(v.thumbnail, { signal: ac.signal }).catch(() => null) : null,
      ]);
      if (ac.signal.aborted) return;
      update({ step: "done", cover: v.thumbnail && URL.createObjectURL(v.thumbnail), before: file.size, after: v.file.size });
      onReady({ videoUrl: video, thumbnailUrl: cover, durationMs: v.durationMs, width: v.width, height: v.height });
    } catch (err) {
      update({ step: "error", message: err.message || "Something went wrong. Please try again." });
    }
  };

  const percent = Math.round((state.progress || 0) * 100);
  return (
    <div className={cn("rounded-xl border-2 border-dashed p-5 text-center", state.step === "error" ? "border-danger" : "border-line-strong")}>
      {state.step === "done" ? (
        <div className="flex items-center gap-4 text-left">
          {state.cover && <img src={state.cover} alt="Video cover" className="h-28 rounded-lg" />}
          <div className="text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-success"><CheckCircle2 className="h-4 w-4" />Video ready</p>
            <p className="text-ink-secondary">{state.after < state.before ? `Compressed from ${mb(state.before)} to ${mb(state.after)}` : mb(state.after)}</p>
          </div>
        </div>
      ) : state.step === "uploading" ? (
        <div role="status">
          <p className="mb-2 text-sm font-semibold text-ink">Uploading… {percent}%</p>
          <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full bg-brand transition-all" style={{ width: `${percent}%` }} /></div>
          <p className="mt-2 text-xs text-ink-muted">Keep this page open. You can fill in the details below.</p>
        </div>
      ) : (
        <>
          <Video className="mx-auto h-8 w-8 text-ink-muted" />
          <p className="mt-2 text-sm text-ink-secondary">A vertical video up to {MAX_SHORT_SECONDS} seconds. We add the Red House watermark for you.</p>
          {state.step === "error" && <p role="alert" className="mt-2 text-sm font-medium text-danger">{state.message}</p>}
        </>
      )}
      <label className="btn-outline btn-sm mt-3 cursor-pointer focus-within:ring-2 focus-within:ring-brand">
        {state.step === "idle" ? "Choose video" : "Choose another video"}
        <input type="file" accept="video/*" onChange={pick} className="sr-only" />
      </label>
    </div>
  );
}

/**
 * Post a new short, or edit one (`short`), which can also replace its video.
 * With `asRedHouse` a Super Admin posts for the company: any listing, live at once.
 */
export default function ShortForm({ short, asRedHouse = false, onDone }) {
  const toast = useUiStore((s) => s.showToast);
  const editing = Boolean(short);
  const needsApproval = !editing || short.status === "rejected";
  const [kind, setKind] = useState(editing && !short.isPromotion ? "listing" : "new");
  const [listings, setListings] = useState(null);
  const [video, setVideo] = useState(null);
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(() => ({
    listing: "", title: short?.title || "", category: short?.category || "", price: short?.price?.min ?? "",
    caption: short?.caption || "",
    districtId: short?.districtId ? String(short.districtId) : "", cityId: short?.cityId ? String(short.cityId) : "",
    locality: short?.locality || "",
  }));
  const set = (patch) => setF((s) => ({ ...s, ...patch }));

  useEffect(() => {
    if (editing) return;
    if (asRedHouse) {
      api.get("/admin/shorts/listings").then(setListings).catch((e) => toast(e.message, "danger"));
      return;
    }
    const now = Date.now();
    api.get("/my-listings")
      .then((rows) => setListings(rows.filter((r) => r.status === "active" && (!r.expiresAt || new Date(r.expiresAt.replace(" ", "T")) > now))))
      .catch(() => setListings([]));
  }, [editing, asRedHouse, toast]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const promotion = kind === "new"
      ? { title: f.title, category: f.category, price: f.price, districtId: f.districtId, cityId: f.cityId, locality: f.locality } : {};
    const details = { caption: f.caption, ...promotion };
    try {
      let saved;
      if (editing) {
        saved = await api.put(`${asRedHouse ? "/admin" : "/agent"}/shorts/${short.id}`, { ...video, ...details });
      } else {
        const [listingKind, listingId] = f.listing.split(":");
        saved = await api.post(asRedHouse ? "/admin/shorts" : "/agent/shorts", { ...video, ...details, ...(kind === "listing" ? { listingKind, listingId } : {}) });
      }
      toast(
  asRedHouse && editing
    ? "Changes saved successfully."
    : saved.status === "pending"
      ? "Sent for approval. It goes live once Red House approves it."
      : asRedHouse
        ? "Short is live"
        : "Short updated",
  "success"
);
      onDone();
    } catch (err) {
      toast(err.message, "danger");
      setBusy(false);
    }
  };

  const chosen = kind === "listing" && f.listing ? listings.find((r) => `${r.listingKind}:${r.id}` === f.listing) : null;
  const category = chosen && listingCategory(chosen);
  const complete = kind === "listing" ? editing || f.listing : f.title.trim() && f.category && f.cityId;

  return (
    <form onSubmit={submit} className="space-y-5">
      {short?.reviewNote && <p className="whitespace-pre-line rounded-lg bg-red-50 p-3 text-sm text-red-800"><strong>Remarks from Red House:</strong> {short.reviewNote}</p>}
      {(!editing || replacing) && <VideoPicker onReady={setVideo} onReset={() => setVideo(null)} />}
      {editing && (
        <div className="flex items-center gap-4">
          {!replacing && short.video.poster && <img src={short.video.poster} alt="Current video cover" className="h-28 rounded-lg" />}
          <Button type="button" variant="outline" size="sm" onClick={() => { setReplacing(!replacing); setVideo(null); }}>
            {replacing ? "Keep the current video" : "Replace video"}
          </Button>
        </div>
      )}

      {!editing && (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="What is this short about?">
          {[["listing", asRedHouse ? "A listing" : "My listing"], ["new", "New promotion"]].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}
              className={cn("rounded-xl border px-3 py-2.5 text-sm font-semibold", kind === value ? "border-brand bg-brand-light text-brand-dark" : "border-line-strong text-ink-secondary")}>
              {label}
            </button>
          ))}
        </div>
      )}

      {kind === "listing" && !editing && (listings?.length === 0 ? (
        <p className="rounded-lg bg-surface-muted p-3 text-sm text-ink-secondary">{asRedHouse ? "There are no active listings." : "You have no active listings."} Choose &quot;New promotion&quot; instead.</p>
      ) : (
        <SearchableSelect
          label="Listing" value={f.listing} onChange={(e) => set({ listing: e.target.value })} placeholder={asRedHouse ? "Search by title or ID…" : "Search your listings…"} disabled={!listings}
          options={[{ value: "", label: listings ? "Select a listing" : "Loading…" }, ...(listings || []).map((r) => ({
            value: `${r.listingKind}:${r.id}`, label: `${r.title || r.businessName} (${listingKindLabel(r.listingKind, r.listingType)})${asRedHouse && r.publicId ? ` · ${r.publicId}` : ""}`,
          }))]}
        />
      ))}

      {chosen && (
        <dl className="space-y-1 rounded-lg bg-surface-muted p-3 text-sm">
          <div><dt className="inline font-semibold">Category · <span lang="ta">கேட்டகிரி</span>: </dt><dd className="inline">{category.label} · <span lang="ta">{category.ta}</span></dd></div>
          <div><dt className="inline font-semibold">Location · <span lang="ta">லொகேஷன்</span>: </dt><dd className="inline">{[chosen.locality, chosen.city, chosen.district].filter(Boolean).join(", ") || "—"}</dd></div>
          <p className="text-xs text-ink-secondary">Taken from {asRedHouse ? "the" : "your"} listing.</p>
        </dl>
      )}

      {kind === "new" && (
        <>
          <Input label="Title" value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} placeholder="e.g. DTCP plots near Saravanampatti" />
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-ink">Category · <span lang="ta">கேட்டகிரி</span></legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SHORT_CATEGORIES.map((c) => (
                <label key={c.value} className={cn("flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm", f.category === c.value ? "border-brand bg-brand-light" : "border-line-strong")}>
                  <input type="radio" name="category" value={c.value} checked={f.category === c.value} onChange={() => set({ category: c.value })} className="mt-0.5" />
                  <span><span className="block font-semibold text-ink">{c.label}</span><span lang="ta" className="block text-ink-secondary">{c.ta}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-ink">Location · <span lang="ta">லொகேஷன்</span></legend>
            <LocationSelects value={f} onChange={set} bilingual />
          </fieldset>
          <Input label="Price in ₹ (optional)" type="number" min="0" inputMode="numeric" value={f.price} onChange={(e) => set({ price: e.target.value })} />
        </>
      )}

      <label className="block text-sm font-medium text-ink">
        Caption (optional)
        <textarea value={f.caption} onChange={(e) => set({ caption: e.target.value })} maxLength={CAPTION_MAX} rows={3} placeholder="Say what makes it special. Add #hashtags."
          className="mt-1 w-full rounded-lg border border-line-strong text-sm font-normal" />
      </label>

      <Button type="submit" loading={busy} disabled={!complete || ((!editing || replacing) && !video)} className="w-full justify-center">
        {asRedHouse && !editing ? "Publish short" : needsApproval && !asRedHouse ? "Send for approval" : "Save changes"}
      </Button>
      {short?.status !== "removed" && (
        <p className="!mt-2 text-center text-xs text-ink-secondary">
          {asRedHouse ? (editing ? "Changes show on the site at once." : "It goes live at once, under the Red House name and phone number.")
            : short?.status === "published" || short?.status === "archived"
            ? "If you change anything, this short leaves the site until Red House approves it again."
            : "Red House checks each short before it appears on the site."}
        </p>
      )}
    </form>
  );
}
