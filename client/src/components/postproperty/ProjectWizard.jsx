import { useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Shield, Sparkles, MapPin, Camera, User, Building2, FileText, PlayCircle, IndianRupee, Phone, LayoutGrid } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import LocationSelects from "./LocationSelects";
import AmenitiesPicker from "./AmenitiesPicker";
import ImageUploader from "./ImageUploader";
import AgentDetailsStep from "./AgentDetailsStep";
import MapPinPicker from "../common/MapPinPicker";
import PlotRowsEditor from "./PlotRowsEditor";
import UnitPriceInput from "./UnitPriceInput";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { useProjectTypes } from "../../hooks/useMasterData";
import { PROJECT_POSSESSION_OPTIONS, bilingualLabel } from "../../lib/bilingual";
import NearbyAreasEditor from "./NearbyAreasEditor";
import { useScrollToTop } from "../../hooks/useScrollToTop";

const MAX_PHOTOS = 10;

const emptyForm = {
  title: "",
  type: "Apartment",
  builder: "", possessionStatus: "", launchDate: "",
  districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "",
  address: "",
  contactPhone: "", whatsappPhone: "", aboutUs: "",
  totalUnits: "", availableUnits: "",
  // Single unit price — an amount per area unit (master price_units code).
  // Defaults to per cent: layouts are priced by the cent.
  unitPrice: "", priceUnit: "per_cent",
  plots: [],
  nearbyAreas: [], nearbyInput: "", nearbyDistance: "", nearbyUnit: "km",
  mapLat: "", mapLng: "",
  // Coordinates of the district/city/locality currently selected, used only to
  // recentre the map pin. Never posted — every payload is built field by field.
  locationCoords: null,
  loanAvailable: false,
  videoUrl: "",
  images: [],
  amenities: [],
  description: "",
  agent: {
    postedBy: "builder", name: "", phone: "", email: "",
    agencyName: "", specialization: "Residential", licenseNo: "", reraId: "",
    // Ticked by default — the poster can still untick it on the last step.
    contactConsent: true,
  },
};

/**
 * Project posting wizard — 4-step flow.
 *   Step 1: Basic Info (title, type, location, nearby, map pin)
 *   Step 2: Media & Amenities (up to 10 photos, YouTube video, amenities)
 *   Step 3: Extras & Description (loan available, description last)
 *   Step 4: Channel Partner Details + Review
 */
export default function ProjectWizard({ onDone, onBack }) {
  const [step, setStep] = useState(0);
  const projectTypes = useProjectTypes();
  const [f, setF] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  // Scrolls the real scroll owner after layout — `window.scrollTo` alone is a
  // no-op here, see the hook.
  const scrollAnchor = useScrollToTop(step);

  const steps = ["Basic Info", "Media & Amenities", "Loan & Description", "Contact & Publish"];

  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0:
        if (!f.title?.trim()) errors.push("Enter project title");
        if (!f.type) errors.push("Select project type");
        if (!f.district) errors.push("Select district");
        if (!f.city) errors.push("Select city");
        // Optional, but never saved when malformed — buyers call these and
        // the server now rejects them too.
        if (f.contactPhone && !/^[6-9]\d{9}$/.test(f.contactPhone)) errors.push("Contact number must be a valid 10-digit mobile");
        if (f.whatsappPhone && !/^[6-9]\d{9}$/.test(f.whatsappPhone)) errors.push("WhatsApp number must be a valid 10-digit mobile");
        if (f.unitPrice !== "" && !(Number(f.unitPrice) > 0)) errors.push("Unit price must be a positive amount");
        break;
      case 1:
        if (f.images.length > MAX_PHOTOS) errors.push(`Maximum ${MAX_PHOTOS} photos allowed`);
        if (f.videoUrl && !/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//.test(f.videoUrl)) {
          errors.push("YouTube link must be a valid youtube.com or youtu.be URL");
        }
        break;
      case 3: {
        const a = f.agent;
        if (!a.name?.trim()) errors.push("Contact name is required");
        if (!/^[6-9]\d{9}$/.test(a.phone || "")) errors.push("Enter a valid 10-digit Indian mobile number");
        if (!a.contactConsent) errors.push("Contact consent checkbox must be ticked");
        break;
      }
    }
    return errors;
  };

  // The editor formats "<name> - <distance> <unit>" and hands back the final
  // string, so this only has to append it and reset the inputs.
  const addNearby = (entry) => {
    setF((s) => ({ ...s, nearbyAreas: [...s.nearbyAreas, entry], nearbyInput: "", nearbyDistance: "" }));
  };
  const removeNearby = (v) => setF((s) => ({ ...s, nearbyAreas: s.nearbyAreas.filter((x) => x !== v) }));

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
      const created = await api.post("/projects", {
        title: f.title,
        type: f.type,
        builder: f.builder.trim() || undefined,
        possessionStatus: f.possessionStatus || undefined,
        launchDate: f.launchDate || undefined,
        district: f.district, city: f.city, locality: f.locality || undefined,
        address: f.address || undefined,
        contactPhone: f.contactPhone || undefined,
        whatsappPhone: f.whatsappPhone || undefined,
        aboutUs: f.aboutUs || undefined,
        totalUnits: f.totalUnits ? Number(f.totalUnits) : undefined,
        availableUnits: f.availableUnits ? Number(f.availableUnits) : undefined,
        unitPrice: f.unitPrice !== "" ? Number(f.unitPrice) : undefined,
        priceUnit: f.unitPrice !== "" ? f.priceUnit : undefined,
        plots: f.plots.filter((p) => p.siteNumber?.trim()),
        nearbyAreas: f.nearbyAreas.length ? f.nearbyAreas : undefined,
        mapLat: f.mapLat ? Number(f.mapLat) : undefined,
        mapLng: f.mapLng ? Number(f.mapLng) : undefined,
        loanAvailable: f.loanAvailable,
        videoUrl: f.videoUrl || undefined,
        images: f.images,
        amenities: f.amenities,
        description: f.description || undefined,
        agent: f.agent,
      });
      toast("Project published", "success");
      onDone?.(created);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not submit project", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={scrollAnchor} className="max-w-4xl mx-auto space-y-4 sm:space-y-6 pb-20">
      <div className="rounded-none sm:rounded-3xl border-0 sm:border border-slate-200/80 bg-white shadow-none sm:shadow-xl sm:shadow-slate-900/5 overflow-hidden">

        <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50/60 via-white to-blue-50/40 p-4 sm:p-8">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{steps[step]}</h2>
        </div>

        <div className="p-4 sm:p-8 space-y-6 sm:space-y-8">
          {step === 0 && (
            <div className="space-y-8">
              <FormBlock icon={Building2} title="Project Basics">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Project Title *" value={f.title} onChange={(e) => set("title", e.target.value)} />
                  <Select label="Project Type *" value={f.type} onChange={(e) => set("type", e.target.value)}
                    options={projectTypes.map((t) => ({ value: t.name, label: bilingualLabel(t) }))} />
                  <Input label="Developer Name" value={f.builder} onChange={(e) => set("builder", e.target.value)}
                    placeholder="e.g. Red House Developers" />
                  <Select label="Possession Status" value={f.possessionStatus} onChange={(e) => set("possessionStatus", e.target.value)}
                    options={[{ value: "", label: "Select status" }, ...PROJECT_POSSESSION_OPTIONS]} />
                  <Input label="Launch Date" type="date" value={f.launchDate} onChange={(e) => set("launchDate", e.target.value)} />
                </div>
              </FormBlock>

              <FormBlock icon={MapPin} title="Location">
                <div className="space-y-4">
                  <LocationSelects value={f} onChange={(patch) => setF((s) => ({ ...s, ...patch }))} />
                  <div className="pt-3 border-t border-slate-100">
                    <Input label="Street Address (optional)" value={f.address} onChange={(e) => set("address", e.target.value)} />
                  </div>
                  <div className="pt-3 border-t border-slate-100">
                    <NearbyAreasEditor
                      items={f.nearbyAreas}
                      name={f.nearbyInput}
                      distance={f.nearbyDistance}
                      unit={f.nearbyUnit}
                      onNameChange={(v) => set("nearbyInput", v)}
                      onDistanceChange={(v) => set("nearbyDistance", v)}
                      onUnitChange={(v) => set("nearbyUnit", v)}
                      onAdd={addNearby}
                      onRemove={removeNearby}
                    />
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

              <FormBlock icon={Phone} title="Contact Details">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Contact Number" value={f.contactPhone}
                    onChange={(e) => set("contactPhone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                    inputMode="numeric" />
                  <Input label="WhatsApp Number" value={f.whatsappPhone}
                    onChange={(e) => set("whatsappPhone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                    inputMode="numeric" />
                </div>
              </FormBlock>

              <FormBlock icon={IndianRupee} title="Unit Price">
                <UnitPriceInput
                  amount={f.unitPrice}
                  unit={f.priceUnit}
                  onAmount={(v) => set("unitPrice", v)}
                  onUnit={(v) => set("priceUnit", v)}
                />
              </FormBlock>

              <FormBlock icon={LayoutGrid} title="Sites / Plots">
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="No. of Sites" type="number" min={0} value={f.totalUnits}
                      onChange={(e) => set("totalUnits", e.target.value)} />
                    <Input label="Available Sites" type="number" min={0} value={f.availableUnits}
                      onChange={(e) => set("availableUnits", e.target.value)} />
                  </div>
                  <div className="pt-3 border-t border-slate-100">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Individual Sites</label>
                    <PlotRowsEditor plots={f.plots} onChange={(v) => set("plots", v)} />
                  </div>
                </div>
              </FormBlock>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-8">
              <FormBlock icon={Camera} title={`Project Photos (up to ${MAX_PHOTOS})`}>
                <ImageUploader
                  images={f.images}
                  onChange={(v) => set("images", v)}
                  min={0}
                  max={MAX_PHOTOS}
                  uploadPath="/uploads/project-image"
                />
              </FormBlock>

              <FormBlock icon={PlayCircle} title="YouTube Video Link">
                <Input value={f.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} placeholder="https://youtube.com/watch?v=..." />
              </FormBlock>

              <FormBlock icon={Sparkles} title="Society & Furniture Amenities">
                <AmenitiesPicker selected={f.amenities} onChange={(v) => set("amenities", v)} />
              </FormBlock>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <FormBlock icon={IndianRupee} title="Financing">
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer hover:border-blue-300">
                  <input type="checkbox" checked={f.loanAvailable} onChange={(e) => set("loanAvailable", e.target.checked)} className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                  <div className="text-sm font-bold text-slate-900">Home loan available</div>
                </label>
              </FormBlock>

              <FormBlock icon={Building2} title="About Us">
                <textarea
                  value={f.aboutUs}
                  onChange={(e) => set("aboutUs", e.target.value)}
                  rows={4}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
              </FormBlock>

              <FormBlock icon={FileText} title="Description">
                <textarea
                  value={f.description}
                  onChange={(e) => set("description", e.target.value)}
                  rows={7}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
              </FormBlock>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8">
              <FormBlock icon={User} title="Channel Partner / Contact Details">
                <AgentDetailsStep value={f.agent} onChange={(v) => set("agent", v)} />
              </FormBlock>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-4">Review</h4>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  {[
                    ["Title", f.title],
                    ["Type", f.type],
                    ["Developer", f.builder || "-"],
                    ["Possession", f.possessionStatus || "-"],
                    ["Launch date", f.launchDate || "-"],
                    ["Location", [f.locality, f.city, f.district].filter(Boolean).join(", ")],
                    ["Address", f.address || "-"],
                    ["Nearby", f.nearbyAreas.length ? f.nearbyAreas.join(", ") : "-"],
                    ["Map pin", f.mapLat && f.mapLng ? `${f.mapLat}, ${f.mapLng}` : "-"],
                    ["Home loan", f.loanAvailable ? "Available" : "Not specified"],
                    ["Photos", `${f.images.length} uploaded`],
                    ["Video", f.videoUrl || "None"],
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
                    Please double-check the project details. Your project goes live to buyers as soon as you publish it.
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
              {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Publishing•</> : <>Publish Project <ArrowRight className="w-5 h-5" /></>}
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
