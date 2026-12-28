import { useState } from "react";
import {
  ArrowLeft, ArrowRight, Loader2, Shield, Sparkles, MapPin, Camera, Building2,
  FileText, PlayCircle, LayoutGrid, Layers, Plus, Trash2,
} from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import LocationSelects from "./LocationSelects";
import AmenitiesPicker from "./AmenitiesPicker";
import FurniturePicker from "./FurniturePicker";
import ImageUploader from "./ImageUploader";
import AgentDetailsStep, { ACCOUNT_PHONE_MISSING } from "./AgentDetailsStep";
import MapPinPicker from "../common/MapPinPicker";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { PROJECT_POSSESSION_OPTIONS } from "../../lib/bilingual";
import { formatINR } from "../../lib/format";
import { cn } from "../../lib/cn";
import { useScrollToTop } from "../../hooks/useScrollToTop";
import { FormBlock, WIZARD_CARD, WIZARD_HEADER, WIZARD_BODY, WIZARD_STEP, WIZARD_FOOTER } from "./WizardShell";
import { forEdit, seedApartment } from "../../lib/editSeed";

const MAX_PHOTOS = 10;
const MAX_TOWERS = 30;
/** Sizes (variants) one tower may list for a single unit type — matches ProjectService. */
const MAX_VARIANTS = 10;

/** Unit types a tower can offer — keys match ProjectService::UNIT_TYPES. */
const UNIT_TYPES = [
  { value: "1bhk", label: "1 BHK" },
  { value: "2bhk", label: "2 BHK" },
  { value: "3bhk", label: "3 BHK" },
  { value: "4bhk", label: "4 BHK" },
  { value: "penthouse", label: "Penthouse" },
];

const POSSESSION_SELECT = [{ value: "", label: "Select status" }, ...PROJECT_POSSESSION_OPTIONS];

let unitSeq = 0;
/** `key` is local only (React key / edit target) — it is not sent to the server. */
const emptyUnit = (type) => ({
  key: `u${++unitSeq}`,
  type,
  available: "", sold: "",
  carpetArea: "", builtUpArea: "",
  price: "", negotiable: false,
  furniture: [],
  amenities: [],
  loanAssistance: false,
  possessionStatus: "", availableFrom: "",
});

const emptyTower = (i) => ({ name: `Tower ${String.fromCharCode(65 + (i % 26))}`, totalFloors: "", units: [] });

const emptyForm = {
  title: "",
  builder: "",
  districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "",
  address: "",
  mapLat: "", mapLng: "",
  locationCoords: null,
  // Layout
  possessionStatus: "", possession: "",
  totalLandArea: "",
  towers: [emptyTower(0)],
  amenities: [],
  images: [],
  videoUrl: "",
  description: "",
  agent: {
    postedBy: "builder", name: "", phone: "", email: "",
    agencyName: "", specialization: "Residential", licenseNo: "", reraId: "",
    contactConsent: true,
  },
};

const num = (v) => (v === "" || v == null ? undefined : Number(v));

/**
 * Apartment project posting wizard — a separate flow from the layout/plot
 * project wizard, built around towers and unit types.
 *   Step 1: Project Details (name, builder, location + map, possession, land area)
 *   Step 2: Towers & Units (per tower: name, floors, 1–4 BHK / Penthouse details)
 *   Step 3: Photos, video, society amenities, description
 *   Step 4: Channel partner details + review
 * Posts to /projects with type "Apartment" and a `towers` array.
 */
export default function ApartmentWizard({ onDone, onBack, existing }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState(() => (existing ? seedApartment(existing, emptyForm) : emptyForm));
  // Edit mode (My Listings → Edit): same form, filled from the listing, saved
  // with PUT. forEdit turns "left empty" into an explicit clear.
  const isEdit = !!existing;
  const save = (path, body) => (isEdit ? api.put(`${path}/${existing.id}`, forEdit(body)) : api.post(path, body));
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const scrollAnchor = useScrollToTop(step);

  const steps = ["Project Details", "Towers & Units", "Photos & Amenities", "Contact & Publish"];

  // ---- tower helpers ------------------------------------------------------
  const setTowerCount = (raw) => {
    const n = Math.max(1, Math.min(MAX_TOWERS, Number(raw) || 1));
    setF((s) => {
      const towers = s.towers.slice(0, n);
      while (towers.length < n) towers.push(emptyTower(towers.length));
      return { ...s, towers };
    });
  };
  const patchTower = (ti, patch) =>
    setF((s) => ({ ...s, towers: s.towers.map((t, i) => (i === ti ? { ...t, ...patch } : t)) }));
  const removeTower = (ti) =>
    setF((s) => (s.towers.length <= 1 ? s : { ...s, towers: s.towers.filter((_, i) => i !== ti) }));
  const order = UNIT_TYPES.map((x) => x.value);
  const sortUnits = (units) => units.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  // The pill adds a type (one size) or removes it with every size listed for it.
  const toggleUnitType = (ti, type) =>
    setF((s) => ({
      ...s,
      towers: s.towers.map((t, i) => {
        if (i !== ti) return t;
        const has = t.units.some((u) => u.type === type);
        const units = has ? t.units.filter((u) => u.type !== type) : [...t.units, emptyUnit(type)];
        return { ...t, units: sortUnits(units) };
      }),
    }));
  // Another size of the same type (e.g. a 650 sq.ft 1 BHK next to a 550 sq.ft one).
  const addVariant = (ti, type) =>
    setF((s) => ({
      ...s,
      towers: s.towers.map((t, i) => {
        if (i !== ti || t.units.filter((u) => u.type === type).length >= MAX_VARIANTS) return t;
        return { ...t, units: sortUnits([...t.units, emptyUnit(type)]) };
      }),
    }));
  const removeVariant = (ti, key) =>
    setF((s) => ({
      ...s,
      towers: s.towers.map((t, i) => (i !== ti ? t : { ...t, units: t.units.filter((u) => u.key !== key) })),
    }));
  const patchUnit = (ti, key, patch) =>
    setF((s) => ({
      ...s,
      towers: s.towers.map((t, i) =>
        i !== ti ? t : { ...t, units: t.units.map((u) => (u.key === key ? { ...u, ...patch } : u)) }),
    }));

  // ---- validation ---------------------------------------------------------
  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0:
        if (!f.title?.trim()) errors.push("Enter project name");
        if (!f.district) errors.push("Select district");
        if (!f.city) errors.push("Select city");
        if (f.possessionStatus === "Upcoming" && !f.possession) errors.push("Enter the available date for an upcoming project");
        break;
      case 1:
        f.towers.forEach((t, i) => {
          const label = t.name?.trim() || `Tower ${i + 1}`;
          if (!t.name?.trim()) errors.push(`Tower ${i + 1}: enter a tower name`);
          if (!t.units.length) errors.push(`${label}: pick at least one unit type`);
          t.units.forEach((u) => {
            const ul = unitLabel(t.units, u);
            if (u.available === "" && u.sold === "") errors.push(`${label} ${ul}: enter available or sold count`);
            if (u.carpetArea && u.builtUpArea && Number(u.carpetArea) > Number(u.builtUpArea)) {
              errors.push(`${label} ${ul}: carpet area can't exceed built-up area`);
            }
          });
          // Two sizes of one type must actually differ, else they belong in one card's unit count.
          const sizes = new Set();
          t.units.forEach((u) => {
            const sizeKey = `${u.type}|${u.carpetArea}|${u.builtUpArea}`;
            if (sizes.has(sizeKey)) {
              errors.push(`${label}: two ${UNIT_TYPES.find((x) => x.value === u.type)?.label} entries have the same area — enter a different size or add the count to one entry`);
            }
            sizes.add(sizeKey);
          });
        });
        if (new Set(f.towers.map((t) => t.name.trim().toLowerCase())).size !== f.towers.length) {
          errors.push("Each tower needs a different name");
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

  const totals = f.towers.reduce(
    (acc, t) => {
      t.units.forEach((u) => {
        acc.available += Number(u.available) || 0;
        acc.sold += Number(u.sold) || 0;
      });
      return acc;
    },
    { available: 0, sold: 0 }
  );

  const submit = async () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }
    setSubmitting(true);
    try {
      const created = await save("/projects", {
        title: f.title.trim(),
        type: "Apartment",
        builder: f.builder.trim() || undefined,
        district: f.district, city: f.city, locality: f.locality || undefined,
        address: f.address || undefined,
        mapLat: num(f.mapLat), mapLng: num(f.mapLng),
        possessionStatus: f.possessionStatus || undefined,
        possession: f.possessionStatus === "Upcoming" ? f.possession || undefined : undefined,
        totalLandArea: num(f.totalLandArea),
        towers: f.towers.map((t) => ({
          name: t.name.trim(),
          totalFloors: num(t.totalFloors),
          units: t.units.map((u) => ({
            type: u.type, // `key` stays client-side
            available: num(u.available), sold: num(u.sold),
            carpetArea: num(u.carpetArea), builtUpArea: num(u.builtUpArea),
            price: num(u.price), negotiable: u.negotiable,
            furniture: u.furniture,
            amenities: u.amenities,
            loanAssistance: u.loanAssistance,
            possessionStatus: u.possessionStatus || undefined,
            availableFrom: u.availableFrom || undefined,
          })),
        })),
        loanAvailable: f.towers.some((t) => t.units.some((u) => u.loanAssistance)),
        amenities: f.amenities,
        images: f.images,
        videoUrl: f.videoUrl || undefined,
        description: f.description || undefined,
        agent: f.agent,
      });
      toast("Apartment published", "success");
      onDone?.(created);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not submit apartment", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={scrollAnchor} className="max-w-4xl mx-auto space-y-4 pb-10 sm:pb-16">
      <div className={WIZARD_CARD}>
        <div className={WIZARD_HEADER}>
          <div className="text-xs font-bold uppercase tracking-wider text-blue-600">Step {step + 1} of {steps.length}</div>
          <h2 className="mt-1 text-lg sm:text-xl font-extrabold text-slate-900">{steps[step]}</h2>
        </div>

        <div className={WIZARD_BODY}>
          <AgentDetailsStep value={f.agent} onChange={(v) => set("agent", v)} visible={step === 0} savedPhone={existing?.contactPhone} />
          {step === 0 && (
            <div className={WIZARD_STEP}>
              <FormBlock icon={Building2} title="Project">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Project Name *" value={f.title} onChange={(e) => set("title", e.target.value)} />
                  <Input label="Builder / Developer Name" value={f.builder} onChange={(e) => set("builder", e.target.value)}
                    placeholder="e.g. Red House Developers" />
                </div>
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

              <FormBlock icon={LayoutGrid} title="Possession & Land Area">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Possession Status" value={f.possessionStatus}
                    onChange={(e) => set("possessionStatus", e.target.value)} options={POSSESSION_SELECT} />
                  {f.possessionStatus === "Upcoming" && (
                    <Input label="Available Date *" type="date" value={f.possession}
                      onChange={(e) => set("possession", e.target.value)} />
                  )}
                  <Input label="Total Project Land Area (sq.ft)" type="number" min={0} value={f.totalLandArea}
                    onChange={(e) => set("totalLandArea", e.target.value)} />
                </div>
              </FormBlock>
            </div>
          )}

          {step === 1 && (
            <div className={WIZARD_STEP}>
              <FormBlock icon={Layers} title="Towers">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Total Towers *" type="number" min={1} max={MAX_TOWERS} value={f.towers.length}
                    onChange={(e) => setTowerCount(e.target.value)} />
                  <div className="flex items-end gap-4 text-sm">
                    <span className="rounded-lg bg-emerald-50 px-3 py-2 font-bold text-emerald-800">{totals.available} available</span>
                    <span className="rounded-lg bg-slate-100 px-3 py-2 font-bold text-slate-700">{totals.sold} sold</span>
                  </div>
                </div>
              </FormBlock>

              {f.towers.map((t, ti) => (
                <div key={ti} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-5 space-y-3 sm:space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-extrabold text-slate-900">Tower {ti + 1}</h3>
                    {f.towers.length > 1 && (
                      <button type="button" onClick={() => removeTower(ti)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700">
                        <Trash2 className="h-4 w-4" /> Remove
                      </button>
                    )}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Tower Name *" value={t.name} onChange={(e) => patchTower(ti, { name: e.target.value })} />
                    <Input label="Total Floors" type="number" min={0} value={t.totalFloors}
                      onChange={(e) => patchTower(ti, { totalFloors: e.target.value })} />
                  </div>

                  <div>
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">No. of Units — pick unit types</div>
                    <div className="flex flex-wrap gap-2">
                      {UNIT_TYPES.map((ut) => {
                        const active = t.units.some((u) => u.type === ut.value);
                        return (
                          <button key={ut.value} type="button" aria-pressed={active}
                            onClick={() => toggleUnitType(ti, ut.value)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition",
                              active ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"
                            )}>
                            {!active && <Plus className="h-3.5 w-3.5" />} {ut.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {t.units.map((u, ui) => {
                    const sameType = t.units.filter((x) => x.type === u.type);
                    const isLastOfType = t.units[ui + 1]?.type !== u.type;
                    const typeLabel = UNIT_TYPES.find((x) => x.value === u.type)?.label;
                    return (
                      <div key={u.key} className="space-y-2">
                        <UnitCard unit={u} label={unitLabel(t.units, u)}
                          onRemove={sameType.length > 1 ? () => removeVariant(ti, u.key) : undefined}
                          onChange={(patch) => patchUnit(ti, u.key, patch)} />
                        {isLastOfType && sameType.length < MAX_VARIANTS && (
                          <button type="button" onClick={() => addVariant(ti, u.type)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-blue-300 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-50">
                            <Plus className="h-3.5 w-3.5" /> Add another {typeLabel} size
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}

              {f.towers.length < MAX_TOWERS && (
                <button type="button" onClick={() => setTowerCount(f.towers.length + 1)}
                  className="inline-flex items-center gap-2 rounded-xl border border-dashed border-blue-400 px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-50">
                  <Plus className="h-4 w-4" /> Add another tower
                </button>
              )}
            </div>
          )}

          {step === 2 && (
            <div className={WIZARD_STEP}>
              <FormBlock icon={Camera} title={`Project Photos (up to ${MAX_PHOTOS})`}>
                <ImageUploader images={f.images} onChange={(v) => set("images", v)} min={0} max={MAX_PHOTOS}
                  uploadPath="/uploads/project-image" />
              </FormBlock>
              <FormBlock icon={PlayCircle} title="YouTube Video Link">
                <Input value={f.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} placeholder="https://youtube.com/watch?v=..." />
              </FormBlock>
              <FormBlock icon={Sparkles} title="Amenities — Society">
                <AmenitiesPicker selected={f.amenities} onChange={(v) => set("amenities", v)} />
              </FormBlock>
              <FormBlock icon={FileText} title="Description">
                <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={6}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
              </FormBlock>
            </div>
          )}

          {step === 3 && (
            <div className={WIZARD_STEP}>

              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-4">Review</h4>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  {[
                    ["Project", f.title],
                    ["Builder", f.builder || "-"],
                    ["Location", [f.locality, f.city, f.district].filter(Boolean).join(", ")],
                    ["Map pin", f.mapLat && f.mapLng ? `${f.mapLat}, ${f.mapLng}` : "-"],
                    ["Possession", [f.possessionStatus, f.possessionStatus === "Upcoming" && f.possession].filter(Boolean).join(" · ") || "-"],
                    ["Land area", f.totalLandArea ? `${f.totalLandArea} sq.ft` : "-"],
                    ["Towers", `${f.towers.length} (${f.towers.map((t) => t.name).join(", ")})`],
                    ["Units", `${totals.available} available · ${totals.sold} sold`],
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

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                <Shield className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-base font-extrabold text-emerald-950">{isEdit ? "Ready to save?" : "Ready to Publish?"}</h4>
                  <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                    Your apartment project goes live to buyers as soon as you publish it.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={WIZARD_FOOTER}>
          <button type="button" onClick={prev}
            className="inline-flex items-center gap-2 h-10 sm:h-11 px-3.5 sm:px-5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition shadow-sm">
            <ArrowLeft className="w-4 h-4" /> {step === 0 ? "Back" : "Previous"}
          </button>
          {step === steps.length - 1 ? (
            <button type="button" onClick={submit} disabled={submitting}
              className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-600/25 transition disabled:opacity-60">
              {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Publishing…</> : <>{isEdit ? "Save Changes" : "Publish Apartment"} <ArrowRight className="w-5 h-5" /></>}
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

/** "1 BHK", or "1 BHK · Size 2" when the tower lists more than one size of that type. */
function unitLabel(units, u) {
  const base = UNIT_TYPES.find((x) => x.value === u.type)?.label || u.type;
  const same = units.filter((x) => x.type === u.type);
  return same.length > 1 ? `${base} · Size ${same.indexOf(u) + 1}` : base;
}

/** One unit type and size (e.g. a 1,100 sq.ft 2 BHK) inside a tower. */
function UnitCard({ unit: u, label, onChange, onRemove }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4 space-y-3 sm:space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-extrabold text-blue-700">{label}</div>
        {onRemove && (
          <button type="button" onClick={onRemove}
            className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700">
            <Trash2 className="h-3.5 w-3.5" /> Remove size
          </button>
        )}
      </div>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
        <Input label="Available (units)" type="number" min={0} value={u.available} onChange={(e) => onChange({ available: e.target.value })} />
        <Input label="Sold (units)" type="number" min={0} value={u.sold} onChange={(e) => onChange({ sold: e.target.value })} />
        <Input label="Carpet Area (sq.ft)" type="number" min={0} value={u.carpetArea} onChange={(e) => onChange({ carpetArea: e.target.value })} />
        <Input label="Built-up Area (sq.ft)" type="number" min={0} value={u.builtUpArea} onChange={(e) => onChange({ builtUpArea: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Input label="Price (₹)" type="number" min={0} value={u.price} onChange={(e) => onChange({ price: e.target.value })} />
          {Number(u.price) > 0 && <div className="mt-1 text-xs font-semibold text-slate-500">{formatINR(Number(u.price))}</div>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Check label="Negotiable" checked={u.negotiable} onChange={(v) => onChange({ negotiable: v })} />
          <Check label="Loan assistance" checked={u.loanAssistance} onChange={(v) => onChange({ loanAssistance: v })} />
        </div>
        <Select label="Possession Status" value={u.possessionStatus}
          onChange={(e) => onChange({ possessionStatus: e.target.value })} options={POSSESSION_SELECT} />
        <Input label="Available From" type="date" value={u.availableFrom} onChange={(e) => onChange({ availableFrom: e.target.value })} />
      </div>
      <FurniturePicker selected={u.furniture} onChange={(v) => onChange({ furniture: v })} />
      {/* Flat-level amenities (parking, servant quarter, piped gas...); society
          amenities stay project-wide in step 3. */}
      <FurniturePicker group="general" title="Amenities for this unit" selected={u.amenities}
        onChange={(v) => onChange({ amenities: v })} />
    </div>
  );
}

function Check({ label, checked, onChange }) {
  return (
    <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 cursor-pointer hover:border-blue-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
      <span className="text-sm font-bold text-slate-800">{label}</span>
    </label>
  );
}

