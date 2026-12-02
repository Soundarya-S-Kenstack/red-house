import { useState } from "react";
import {
  ArrowLeft, ArrowRight, Loader2, Shield, MapPin, Camera, FileText, PlayCircle,
  Handshake, LandPlot, Building, Route,
} from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import LocationSelects from "./LocationSelects";
import ImageUploader from "./ImageUploader";
import AgentDetailsStep, { ACCOUNT_PHONE_MISSING } from "./AgentDetailsStep";
import MapPinPicker from "../common/MapPinPicker";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { cn } from "../../lib/cn";
import { useScrollToTop } from "../../hooks/useScrollToTop";
import {
  JV_PROJECT_TYPES, JV_LAND_TYPES, JV_TERMS, JV_AREA_UNITS, JV_ROAD_UNITS,
  jvLabel, jvTermsText, formatLandArea, formatRoadWidth, shareRatio,
} from "../../lib/jv";

const MAX_PHOTOS = 10;
const MOBILE = /^[6-9]\d{9}$/;

const emptyForm = {
  title: "",
  districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "",
  address: "",
  landmark: "",
  mapLat: "", mapLng: "",
  locationCoords: null,
  projectTypes: [],
  landType: "",
  landArea: "",
  landAreaUnit: "acres",
  terms: [],
  ownerBuiltupShare: "",
  ownerProfitShare: "",
  roadWidth: "",
  roadWidthUnit: "ft",
  images: [],
  videoUrl: "",
  description: "",
  whatsappSame: true,
  whatsappPhone: "",
  agent: {
    postedBy: "owner", name: "", phone: "", email: "",
    agencyName: "", specialization: "Residential", licenseNo: "", reraId: "",
    contactConsent: true,
  },
};

const num = (v) => (v === "" || v == null ? undefined : Number(v));
const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const validPct = (v) => v === "" || (Number(v) > 0 && Number(v) < 100);

/**
 * Joint Venture posting wizard — its own listing type (listingType "jv"):
 * a landowner offering land to a developer for joint development.
 *   Step 1: Location (district, city, area, address, landmark, Google map)
 *           + Land (property type, project type, area with unit)
 *   Step 2: JV terms (built-up share / profit share / negotiable) + road width
 *   Step 3: Photos, video URL, description
 *   Step 4: Contact + WhatsApp, review and publish
 */
export default function JvWizard({ onDone, onBack }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const scrollAnchor = useScrollToTop(step);

  const steps = ["Location & Land", "JV Terms & Road", "Photos & Description", "Contact & Publish"];

  const jvDraft = () => ({
    landmark: f.landmark.trim() || undefined,
    projectTypes: f.projectTypes,
    landType: f.landType,
    landArea: num(f.landArea),
    landAreaUnit: f.landAreaUnit,
    terms: f.terms,
    ownerBuiltupShare: f.terms.includes("builtup_share") ? num(f.ownerBuiltupShare) : undefined,
    ownerProfitShare: f.terms.includes("profit_share") ? num(f.ownerProfitShare) : undefined,
    roadWidth: num(f.roadWidth),
    roadWidthUnit: f.roadWidthUnit,
    contactPhone: f.agent.phone,
    whatsappPhone: f.whatsappSame ? f.agent.phone : f.whatsappPhone,
  });

  // "2.5 Acre Agriculture land for JV" when the poster leaves the title blank.
  const autoTitle = () => {
    const area = formatLandArea({ landArea: f.landArea, landAreaUnit: f.landAreaUnit });
    const land = f.landType && f.landType !== "others" ? jvLabel("landType", f.landType) : "";
    return [area, land, "land for Joint Venture"].filter(Boolean).join(" ");
  };

  // ---- validation ---------------------------------------------------------
  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0:
        if (!f.district) errors.push("Select district");
        if (!f.city) errors.push("Select city");
        if (!f.landType) errors.push("Choose the property type");
        if (!f.projectTypes.length) errors.push("Choose at least one project type");
        if (!(Number(f.landArea) > 0)) errors.push("Enter the land area");
        break;
      case 1:
        if (!f.terms.length) errors.push("Choose the JV terms");
        if (f.terms.includes("builtup_share") && !validPct(f.ownerBuiltupShare)) {
          errors.push("Landowner built-up share must be between 1 and 99 %");
        }
        if (f.terms.includes("profit_share") && !validPct(f.ownerProfitShare)) {
          errors.push("Landowner profit share must be between 1 and 99 %");
        }
        if (f.roadWidth !== "" && !(Number(f.roadWidth) > 0)) errors.push("Road width must be a positive number");
        break;
      case 2:
        if (f.images.length > MAX_PHOTOS) errors.push(`Maximum ${MAX_PHOTOS} photos allowed`);
        if (f.videoUrl && !/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//.test(f.videoUrl)) {
          errors.push("YouTube link must be a valid youtube.com or youtu.be URL");
        }
        break;
      case 3: {
        const a = f.agent;
        if (!MOBILE.test(a.phone || "")) errors.push(ACCOUNT_PHONE_MISSING);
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
        listingType: "jv",
        title: f.title.trim() || autoTitle(),
        district: f.district, city: f.city, locality: f.locality || undefined,
        address: f.address || undefined,
        mapLat: num(f.mapLat), mapLng: num(f.mapLng),
        jv: jvDraft(),
        images: f.images,
        videoUrl: f.videoUrl || undefined,
        description: f.description || undefined,
        agent: f.agent,
      });
      toast("Joint venture published", "success");
      onDone?.(created);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not submit joint venture", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  const draft = jvDraft();

  return (
    <div ref={scrollAnchor} className="max-w-4xl mx-auto space-y-4 sm:space-y-6 pb-20">
      <div className="rounded-none sm:rounded-3xl border-0 sm:border border-slate-200/80 bg-white shadow-none sm:shadow-xl sm:shadow-slate-900/5 overflow-hidden">
        <div className="border-b border-slate-100 bg-gradient-to-r from-emerald-50/60 via-white to-emerald-50/40 p-4 sm:p-8">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">Step {step + 1} of {steps.length}</div>
          <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900">{steps[step]}</h2>
        </div>

        <div className="p-4 sm:p-8 space-y-6 sm:space-y-8">
          <AgentDetailsStep value={f.agent} onChange={(v) => set("agent", v)} />
          {step === 0 && (
            <div className="space-y-8">
              <FormBlock icon={MapPin} title="Location & Google Map">
                <div className="space-y-4">
                  <LocationSelects value={f} onChange={(patch) => setF((s) => ({ ...s, ...patch }))} />
                  <div className="grid gap-4 pt-3 border-t border-slate-100 sm:grid-cols-2">
                    <Input label="Address (optional)" value={f.address} onChange={(e) => set("address", e.target.value)} />
                    <Input label="Landmark (optional)" value={f.landmark} onChange={(e) => set("landmark", e.target.value)}
                      placeholder="e.g. Near Mattuthavani bus stand" maxLength={150} />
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

              <FormBlock icon={LandPlot} title="Land">
                <div className="space-y-5">
                  <ChipGroup label="Property type *" options={JV_LAND_TYPES} selected={f.landType ? [f.landType] : []}
                    onToggle={(v) => set("landType", v)} />
                  <div>
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Area *</div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:max-w-md">
                      <Input type="number" min={0} step="any" value={f.landArea} placeholder="e.g. 2.5"
                        aria-label="Land area" onChange={(e) => set("landArea", e.target.value)} />
                      <Select value={f.landAreaUnit} aria-label="Area unit" wrapperClassName="mb-0 w-32"
                        onChange={(e) => set("landAreaUnit", e.target.value)}
                        options={JV_AREA_UNITS.map((o) => ({ value: o.value, label: o.label }))} />
                    </div>
                  </div>
                </div>
              </FormBlock>

              <FormBlock icon={Building} title="Project type">
                <ChipGroup label="What can be developed? * (pick all that apply)" options={JV_PROJECT_TYPES}
                  selected={f.projectTypes} onToggle={(v) => set("projectTypes", toggleIn(f.projectTypes, v))} />
              </FormBlock>

              <FormBlock icon={FileText} title="Listing title (optional)">
                <Input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={200}
                  placeholder={autoTitle() || "e.g. 3 Acre land for JV near Ring Road"} />
                <p className="mt-1 text-xs text-slate-500">Leave blank to use the suggestion shown.</p>
              </FormBlock>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-8">
              <FormBlock icon={Handshake} title="JV terms">
                <div className="space-y-5">
                  <ChipGroup label="Terms offered * (pick all that apply)" options={JV_TERMS} selected={f.terms}
                    onToggle={(v) => set("terms", toggleIn(f.terms, v))} />
                  {f.terms.includes("builtup_share") && (
                    <ShareInput label="Built-up area share — landowner %" value={f.ownerBuiltupShare}
                      onChange={(v) => set("ownerBuiltupShare", v)} />
                  )}
                  {f.terms.includes("profit_share") && (
                    <ShareInput label="Profit share — landowner %" value={f.ownerProfitShare}
                      onChange={(v) => set("ownerProfitShare", v)} />
                  )}
                </div>
              </FormBlock>

              <FormBlock icon={Route} title="Road width">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:max-w-md">
                  <Input type="number" min={0} step="any" value={f.roadWidth} placeholder="e.g. 30"
                    aria-label="Road width" onChange={(e) => set("roadWidth", e.target.value)} />
                  <Select value={f.roadWidthUnit} aria-label="Road width unit" wrapperClassName="mb-0 w-32"
                    onChange={(e) => set("roadWidthUnit", e.target.value)}
                    options={JV_ROAD_UNITS.map((o) => ({ value: o.value, label: o.label }))} />
                </div>
              </FormBlock>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <FormBlock icon={Camera} title={`Photos (up to ${MAX_PHOTOS})`}>
                <ImageUploader images={f.images} onChange={(v) => set("images", v)} min={0} max={MAX_PHOTOS} />
              </FormBlock>
              <FormBlock icon={PlayCircle} title="Video URL (YouTube)">
                <Input value={f.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} placeholder="https://youtube.com/watch?v=..." />
              </FormBlock>
              <FormBlock icon={FileText} title="Description">
                <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={6}
                  placeholder="Soil / approval status, patta details, nearby roads and landmarks, expectations from the developer…"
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
                    ["Title", f.title.trim() || autoTitle()],
                    ["Location", [f.locality, f.city, f.district].filter(Boolean).join(", ")],
                    ["Landmark", f.landmark],
                    ["Map pin", f.mapLat && f.mapLng ? `${f.mapLat}, ${f.mapLng}` : "-"],
                    ["Property type", f.landType ? jvLabel("landType", f.landType) : ""],
                    ["Project type", f.projectTypes.map((v) => jvLabel("projectTypes", v)).join(", ")],
                    ["Area", formatLandArea(draft)],
                    ["JV terms", jvTermsText(draft)],
                    ["Road width", formatRoadWidth(draft)],
                    ["Photos", `${f.images.length} uploaded`],
                    ["Contact", f.agent.phone],
                    ["WhatsApp", draft.whatsappPhone],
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
                    Your joint venture goes live to builders and developers as soon as you publish it.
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
              {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Publishing…</> : <>Publish JV <ArrowRight className="w-5 h-5" /></>}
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

/** Landowner % input that shows the resulting "landowner : developer" split. */
function ShareInput({ label, value, onChange }) {
  const ratio = shareRatio(value);
  return (
    <div className="sm:max-w-md">
      <Input label={label} type="number" min={1} max={99} step="any" value={value}
        onChange={(e) => onChange(e.target.value)} placeholder="e.g. 60 (optional)" />
      <div className="mt-1 text-xs font-semibold text-slate-500">
        {ratio ? `Landowner : Developer = ${ratio}` : "Leave blank if the split is open for discussion."}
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
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-100">
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <h3 className="text-sm sm:text-base font-bold text-slate-900 min-w-0">{title}</h3>
      </div>
      <div>{children}</div>
    </div>
  );
}
