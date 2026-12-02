import { useState } from "react";
import {
  ArrowLeft, ArrowRight, Loader2, Shield, Sparkles, MapPin, Camera, BedDouble,
  FileText, PlayCircle, Users, Utensils, Sofa, Plus, Trash2, Hotel,
} from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import LocationSelects from "./LocationSelects";
import AmenitiesPicker from "./AmenitiesPicker";
import ImageUploader from "./ImageUploader";
import AgentDetailsStep, { ACCOUNT_PHONE_MISSING } from "./AgentDetailsStep";
import MapPinPicker from "../common/MapPinPicker";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { formatINR } from "../../lib/format";
import { cn } from "../../lib/cn";
import { useScrollToTop } from "../../hooks/useScrollToTop";
import {
  PG_FOR, PG_SUITED_FOR, PG_MEALS, PG_COMMON_AREAS, PG_SHARING, PG_ROOM_AMENITIES, pgLabel,
} from "../../lib/pg";

const MAX_PHOTOS = 10;

const emptySharing = (type) => ({ type, rent: "", deposit: "", amenities: [] });

const emptyForm = {
  title: "",
  districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "",
  address: "",
  mapLat: "", mapLng: "",
  locationCoords: null,
  pgFor: [],
  suitedFor: [],
  foodAvailable: null, // null = not answered, true / false
  meals: [],
  commonAreas: [],
  totalBeds: "",
  availableBeds: "",
  sharing: [emptySharing("double")],
  amenities: [],
  images: [],
  videoUrl: "",
  description: "",
  agent: {
    postedBy: "owner", name: "", phone: "", email: "",
    agencyName: "", specialization: "Residential", licenseNo: "", reraId: "",
    contactConsent: true,
  },
};

const num = (v) => (v === "" || v == null ? undefined : Number(v));
const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * PG / Hostel posting wizard — its own listing type (listingType "pg"),
 * separate from rent homes and apartment projects.
 *   Step 1: PG Details (name, location + map, PG for, suited for, food, common access)
 *   Step 2: Beds & Sharing (total / available beds; per sharing type: rent,
 *           security deposit, individual amenities; "+ Add" more types)
 *   Step 3: Amenities, photos, video, description
 *   Step 4: Contact details + review
 */
export default function PgWizard({ onDone, onBack }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const scrollAnchor = useScrollToTop(step);

  const steps = ["PG / Hostel Details", "Beds & Sharing", "Amenities & Photos", "Contact & Publish"];

  // ---- sharing helpers ----------------------------------------------------
  const unusedTypes = PG_SHARING.filter((o) => !f.sharing.some((s) => s.type === o.value));
  const addSharing = () => {
    if (!unusedTypes.length) return;
    setF((s) => ({ ...s, sharing: [...s.sharing, emptySharing(unusedTypes[0].value)] }));
  };
  const patchSharing = (i, patch) =>
    setF((s) => ({ ...s, sharing: s.sharing.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const removeSharing = (i) =>
    setF((s) => (s.sharing.length <= 1 ? s : { ...s, sharing: s.sharing.filter((_, j) => j !== i) }));

  // ---- validation ---------------------------------------------------------
  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0:
        if (!f.title?.trim()) errors.push("Enter the PG / Hostel name");
        if (!f.district) errors.push("Select district");
        if (!f.city) errors.push("Select city");
        if (!f.pgFor.length) errors.push("Choose who the PG is for (Girls / Boys)");
        if (f.foodAvailable === null) errors.push("Tell us whether food is provided");
        if (f.foodAvailable && !f.meals.length) errors.push("Pick the meals provided");
        break;
      case 1:
        if (f.totalBeds !== "" && f.availableBeds !== "" && Number(f.availableBeds) > Number(f.totalBeds)) {
          errors.push("Available beds can't exceed total beds");
        }
        if (!f.sharing.length) errors.push("Add at least one sharing option");
        f.sharing.forEach((s) => {
          if (!(Number(s.rent) > 0)) errors.push(`${pgLabel("sharing", s.type)}: enter the monthly rent`);
        });
        if (new Set(f.sharing.map((s) => s.type)).size !== f.sharing.length) {
          errors.push("Each sharing type can only be added once");
        }
        break;
      case 2:
        if (f.images.length > MAX_PHOTOS) errors.push(`Maximum ${MAX_PHOTOS} photos allowed`);
        if (f.videoUrl && !/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//.test(f.videoUrl)) {
          errors.push("YouTube link must be a valid youtube.com or youtu.be URL");
        }
        break;
      case 3: {
        const a = f.agent;
        if (!/^[6-9]\d{9}$/.test(a.phone || "")) errors.push(ACCOUNT_PHONE_MISSING);
        break;
      }
    }
    return errors;
  };

  const prev = () => (step === 0 ? onBack?.() : setStep((s) => Math.max(0, s - 1)));
  const next = () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }
    setStep((s) => Math.min(steps.length - 1, s + 1));
  };

  const submit = async () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }
    setSubmitting(true);
    try {
      const created = await api.post("/properties", {
        listingType: "pg",
        category: "residential",
        type: "PG",
        title: f.title.trim(),
        district: f.district, city: f.city, locality: f.locality || undefined,
        address: f.address || undefined,
        mapLat: num(f.mapLat), mapLng: num(f.mapLng),
        pg: {
          pgFor: f.pgFor,
          suitedFor: f.suitedFor,
          food: { available: !!f.foodAvailable, meals: f.foodAvailable ? f.meals : [] },
          commonAreas: f.commonAreas,
          totalBeds: num(f.totalBeds),
          availableBeds: num(f.availableBeds),
          sharing: f.sharing.map((s) => ({
            type: s.type, rent: num(s.rent), deposit: num(s.deposit), amenities: s.amenities,
          })),
        },
        amenities: f.amenities,
        images: f.images,
        videoUrl: f.videoUrl || undefined,
        description: f.description || undefined,
        agent: f.agent,
      });
      toast("PG / Hostel published", "success");
      onDone?.(created);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not submit PG / Hostel", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  const rents = f.sharing.map((s) => Number(s.rent)).filter((n) => n > 0);

  return (
    <div ref={scrollAnchor} className="max-w-4xl mx-auto space-y-4 sm:space-y-6 pb-20">
      <div className="rounded-none sm:rounded-3xl border-0 sm:border border-slate-200/80 bg-white shadow-none sm:shadow-xl sm:shadow-slate-900/5 overflow-hidden">
        <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50/60 via-white to-blue-50/40 p-4 sm:p-8">
          <div className="text-xs font-bold uppercase tracking-wider text-blue-600">Step {step + 1} of {steps.length}</div>
          <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900">{steps[step]}</h2>
        </div>

        <div className="p-4 sm:p-8 space-y-6 sm:space-y-8">
          <AgentDetailsStep value={f.agent} onChange={(v) => set("agent", v)} />
          {step === 0 && (
            <div className="space-y-8">
              <FormBlock icon={Hotel} title="PG / Hostel">
                <Input label="PG / Hostel Name *" value={f.title} onChange={(e) => set("title", e.target.value)}
                  placeholder="e.g. Sri Lakshmi Ladies Hostel" />
              </FormBlock>

              <FormBlock icon={MapPin} title="Location & Google Map">
                <div className="space-y-4">
                  <LocationSelects value={f} onChange={(patch) => setF((s) => ({ ...s, ...patch }))} />
                  <div className="pt-3 border-t border-slate-100">
                    <Input label="Street Address (optional)" value={f.address} onChange={(e) => set("address", e.target.value)} />
                  </div>
                  <div className="pt-3 border-t border-slate-100">
                    <MapPinPicker
                      lat={f.mapLat ? Number(f.mapLat) : null}
                      lng={f.mapLng ? Number(f.mapLng) : null}
                      locationHint={f.locationCoords}
                      onChange={({ lat, lng }) => setF((s) => ({ ...s, mapLat: lat, mapLng: lng }))}
                    />
                  </div>
                </div>
              </FormBlock>

              <FormBlock icon={Users} title="Who is it for?">
                <div className="space-y-5">
                  <ChipGroup label="PG for * (pick one or both)" options={PG_FOR} selected={f.pgFor}
                    onToggle={(v) => set("pgFor", toggleIn(f.pgFor, v))} />
                  <ChipGroup label="Best suited for (pick one or both)" options={PG_SUITED_FOR} selected={f.suitedFor}
                    onToggle={(v) => set("suitedFor", toggleIn(f.suitedFor, v))} />
                </div>
              </FormBlock>

              <FormBlock icon={Utensils} title="Food">
                <div className="space-y-5">
                  <ChipGroup label="Food provided? *"
                    options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]}
                    selected={f.foodAvailable === null ? [] : [f.foodAvailable ? "yes" : "no"]}
                    onToggle={(v) => set("foodAvailable", v === "yes")} />
                  {f.foodAvailable && (
                    <ChipGroup label="Meals provided * (pick all that apply)" options={PG_MEALS} selected={f.meals}
                      onToggle={(v) => set("meals", toggleIn(f.meals, v))} />
                  )}
                </div>
              </FormBlock>

              <FormBlock icon={Sofa} title="Common Access">
                <ChipGroup options={PG_COMMON_AREAS} selected={f.commonAreas}
                  onToggle={(v) => set("commonAreas", toggleIn(f.commonAreas, v))} />
              </FormBlock>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <FormBlock icon={BedDouble} title="Beds">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="No. of Beds" type="number" min={0} value={f.totalBeds}
                    onChange={(e) => set("totalBeds", e.target.value)} />
                  <Input label="Available Beds" type="number" min={0} value={f.availableBeds}
                    onChange={(e) => set("availableBeds", e.target.value)} />
                </div>
              </FormBlock>

              {f.sharing.map((s, i) => {
                const typeOptions = PG_SHARING.filter((o) => o.value === s.type || !f.sharing.some((x) => x.type === o.value));
                return (
                  <div key={i} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-base font-extrabold text-slate-900">Sharing option {i + 1}</h3>
                      {f.sharing.length > 1 && (
                        <button type="button" onClick={() => removeSharing(i)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700">
                          <Trash2 className="h-4 w-4" /> Remove
                        </button>
                      )}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Select label="Sharing *" value={s.type} onChange={(e) => patchSharing(i, { type: e.target.value })}
                        options={typeOptions.map((o) => ({ value: o.value, label: o.label }))} />
                      <div>
                        <Input label="Rent / month (₹) *" type="number" min={0} value={s.rent}
                          onChange={(e) => patchSharing(i, { rent: e.target.value })} />
                        {Number(s.rent) > 0 && <div className="mt-1 text-xs font-semibold text-slate-500">{formatINR(Number(s.rent))} / bed</div>}
                      </div>
                      <div>
                        <Input label="Security Deposit (₹)" type="number" min={0} value={s.deposit}
                          onChange={(e) => patchSharing(i, { deposit: e.target.value })} />
                        {Number(s.deposit) > 0 && <div className="mt-1 text-xs font-semibold text-slate-500">{formatINR(Number(s.deposit))}</div>}
                      </div>
                    </div>
                    <ChipGroup label="Individual Amenities" options={PG_ROOM_AMENITIES} selected={s.amenities}
                      onToggle={(v) => patchSharing(i, { amenities: toggleIn(s.amenities, v) })} />
                  </div>
                );
              })}

              {unusedTypes.length > 0 && (
                <button type="button" onClick={addSharing}
                  className="inline-flex items-center gap-2 rounded-xl border border-dashed border-blue-400 px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-50">
                  <Plus className="h-4 w-4" /> Add sharing option
                </button>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <FormBlock icon={Sparkles} title="Amenities">
                <AmenitiesPicker selected={f.amenities} onChange={(v) => set("amenities", v)} />
              </FormBlock>
              <FormBlock icon={Camera} title={`Photos (up to ${MAX_PHOTOS})`}>
                <ImageUploader images={f.images} onChange={(v) => set("images", v)} min={0} max={MAX_PHOTOS} />
              </FormBlock>
              <FormBlock icon={PlayCircle} title="YouTube Video Link">
                <Input value={f.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} placeholder="https://youtube.com/watch?v=..." />
              </FormBlock>
              <FormBlock icon={FileText} title="Description">
                <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={6}
                  placeholder="House rules, timings, nearby colleges / offices, transport…"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
              </FormBlock>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8">

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-4">Review</h4>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  {[
                    ["Name", f.title],
                    ["Location", [f.locality, f.city, f.district].filter(Boolean).join(", ")],
                    ["Map pin", f.mapLat && f.mapLng ? `${f.mapLat}, ${f.mapLng}` : "-"],
                    ["PG for", f.pgFor.map((v) => pgLabel("pgFor", v)).join(" & ")],
                    ["Best suited for", f.suitedFor.map((v) => pgLabel("suitedFor", v)).join(", ")],
                    ["Food", f.foodAvailable ? f.meals.map((v) => pgLabel("meals", v)).join(", ") : "Not provided"],
                    ["Common access", f.commonAreas.map((v) => pgLabel("commonAreas", v)).join(", ")],
                    ["Beds", [f.totalBeds && `${f.totalBeds} total`, f.availableBeds && `${f.availableBeds} available`].filter(Boolean).join(" · ")],
                    ["Sharing", f.sharing.map((s) => pgLabel("sharing", s.type)).join(", ")],
                    ["Rent", rents.length ? `${formatINR(Math.min(...rents))}${rents.length > 1 ? ` – ${formatINR(Math.max(...rents))}` : ""} / month` : "-"],
                    ["Photos", `${f.images.length} uploaded`],
                    ["Amenities", f.amenities.length ? `${f.amenities.length} selected` : "None"],
                  ].map(([label, value]) => (
                    <div key={label} className="border-b border-slate-100 pb-3">
                      <dt className="text-xs font-semibold text-slate-400">{label}</dt>
                      <dd className="text-sm font-extrabold text-slate-900 mt-0.5">{value || "-"}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-4 shadow-sm">
                <Shield className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-extrabold text-emerald-950">Ready to Publish?</h4>
                  <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                    Your PG / Hostel goes live to tenants as soon as you publish it.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 bg-slate-50 px-4 sm:px-8 py-3 sm:py-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <button type="button" onClick={prev}
            className="inline-flex items-center gap-2 h-10 sm:h-11 px-3.5 sm:px-5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition shadow-sm">
            <ArrowLeft className="w-4 h-4" /> {step === 0 ? "Back" : "Previous"}
          </button>
          {step === steps.length - 1 ? (
            <button type="button" onClick={submit} disabled={submitting}
              className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-600/25 transition disabled:opacity-60">
              {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Publishing…</> : <>Publish PG <ArrowRight className="w-5 h-5" /></>}
            </button>
          ) : (
            <button type="button" onClick={next}
              className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-blue-600/25 transition">
              Continue <ArrowRight className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Toggle-chip multi/single select over [{value, label, ta?}]. */
function ChipGroup({ label, options, selected, onToggle }) {
  return (
    <div>
      {label && <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{label}</div>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = selected.includes(o.value);
          return (
            <button key={o.value} type="button" aria-pressed={active} onClick={() => onToggle(o.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition",
                active ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"
              )}>
              {o.label}
              {o.ta && <span lang="ta" className={cn("text-xs font-normal", active ? "text-blue-100" : "text-slate-400")}>{o.ta}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FormBlock({ icon: Icon, title, children }) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-3 sm:gap-3.5 pb-4 border-b border-slate-100">
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <h3 className="text-sm sm:text-base font-bold text-slate-900 min-w-0">{title}</h3>
      </div>
      <div>{children}</div>
    </div>
  );
}
