import { useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Sparkles, MapPin, Camera, CheckCircle2, Building2, FileText, IndianRupee, LayoutGrid } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import LocationSelects from "../postproperty/LocationSelects";
import AmenitiesPicker from "../postproperty/AmenitiesPicker";
import ImageUploader from "../postproperty/ImageUploader";
import PlotRowsEditor from "../postproperty/PlotRowsEditor";
import UnitPriceInput from "../postproperty/UnitPriceInput";
import NearbyAreasEditor from "../postproperty/NearbyAreasEditor";
import MapPinPicker from "../common/MapPinPicker";
import { adminApi } from "../../lib/adminApi";
import CustomerContactField from "../postproperty/CustomerContactField";
import { CUSTOMER_PHONE_INVALID, isMobile, listingPhone, useAccountContact } from "../../hooks/useAccountContact";
import { ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { useProjectTypes } from "../../hooks/useMasterData";
import { PROJECT_POSSESSION_OPTIONS, bilingualLabel } from "../../lib/bilingual";
import { useScrollToTop } from "../../hooks/useScrollToTop";

/**
 * Admin project editor — mirrors the public ProjectWizard
 * (components/postproperty/ProjectWizard.jsx) so admins, channel partners and
 * the public form all capture the same fields.
 *
 *   Step 1: Basics, location, contact, sites
 *   Step 2: Media & amenities (10 photos, YouTube; furniture is per site)
 *   Step 3: Loan, about us, description (description last)
 *
 * Per requirement #14 there is deliberately no price range, BHK or raw
 * latitude/longitude input — location uses the map pin instead.
 * The admin-only Moderation block is the one addition over the public flow.
 */

const MAX_PHOTOS = 10;
const STEPS = ["Basics & Location", "Media & Amenities", "Details & Publish"];

const emptyForm = {
  title: "",
  type: "Apartment",
  builder: "", possessionStatus: "", launchDate: "",
  districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "",
  address: "",
  contactPhone: "", customerPhone: "", aboutUs: "",
  totalUnits: "", availableUnits: "",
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
  modStatus: "", modFeatured: false, modVerified: false,
};

function seedFromExisting(row) {
  if (!row) return emptyForm;
  return {
    ...emptyForm,
    title: row.title || "",
    type: row.type || row.projectType || "Apartment",
    builder: row.builder || row.builder_name || "",
    possessionStatus: row.possessionStatus || row.possession_status || "",
    // The API sends a DATE ("2026-11-01"); keep only the part <input type=date> takes.
    launchDate: String(row.launchDate || row.launch_date || "").slice(0, 10),
    districtId: row.districtId || row.district_id || "",
    district: row.district || "",
    cityId: row.cityId || row.city_id || "",
    city: row.city || "",
    areaId: row.areaId || row.area_id || "",
    locality: row.locality || "",
    address: row.address || "",
    contactPhone: row.contactPhone || row.contact_phone || "",
    customerPhone: row.contactPhone || row.contact_phone || "",
    aboutUs: row.aboutUs || row.about_us || "",
    totalUnits: row.totalUnits ?? row.total_units ?? "",
    availableUnits: row.availableUnits ?? row.available_units ?? "",
    unitPrice: row.unitPrice ?? row.unit_price ?? "",
    priceUnit: row.priceUnit || row.price_unit || "per_cent",
    plots: Array.isArray(row.plots) ? row.plots : [],
    nearbyAreas: Array.isArray(row.nearbyAreas) ? row.nearbyAreas : [],
    mapLat: row.mapLat ?? row.map_lat ?? "",
    mapLng: row.mapLng ?? row.map_lng ?? "",
    loanAvailable: !!(row.loanAvailable ?? row.loan_available),
    videoUrl: row.videoUrl || row.video_url || "",
    images: Array.isArray(row.images) ? row.images : [],
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    description: row.description || "",
    modStatus: row.status || "",
    modFeatured: !!row.featured,
    modVerified: !!row.verified,
  };
}

export default function ProjectFormWizard({ existing = null, onDone, onCancel, lockedType }) {
  const isEdit = !!existing;
  const [step, setStep] = useState(0);
  const projectTypes = useProjectTypes();
  // New projects opened from ProjectTypeFlow arrive with the type already
  // picked ("Layout"); edits keep the stored type and its picker.
  const [f, setF] = useState(() => {
    const seeded = seedFromExisting(existing);
    return lockedType && !existing ? { ...seeded, type: lockedType } : seeded;
  });
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  // Used when no customer number is typed.
  useAccountContact(!isEdit, ({ phone }) =>
    setF((s) => ({ ...s, contactPhone: s.contactPhone || phone })));

  // Scrolls the real scroll owner after layout — `window.scrollTo` alone is a
  // no-op here, see the hook.
  const scrollAnchor = useScrollToTop(step);

  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0:
        if (!f.title?.trim()) errors.push("Enter project title");
        if (!f.type) errors.push("Select project type");
        if (!f.district) errors.push("Select district");
        if (!f.city) errors.push("Select city");
        if (f.customerPhone && !isMobile(f.customerPhone)) errors.push(CUSTOMER_PHONE_INVALID);
        if (f.unitPrice !== "" && !(Number(f.unitPrice) > 0)) errors.push("Unit price must be a positive amount");
        break;
      case 1:
        if (f.images.length > MAX_PHOTOS) errors.push(`Maximum ${MAX_PHOTOS} photos allowed`);
        if (f.videoUrl && !/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//.test(f.videoUrl)) {
          errors.push("YouTube link must be a valid youtube.com or youtu.be URL");
        }
        break;
    }
    return errors;
  };

  // The editor formats "<name> - <distance> <unit>" and hands back the final
  // string, so this only has to append it and reset the inputs.
  const addNearby = (entry) => {
    setF((s) => ({ ...s, nearbyAreas: [...s.nearbyAreas, entry], nearbyInput: "", nearbyDistance: "" }));
  };
  const removeNearby = (v) => setF((s) => ({ ...s, nearbyAreas: s.nearbyAreas.filter((x) => x !== v) }));

  const prev = () => (step === 0 ? onCancel?.() : setStep((s) => Math.max(0, s - 1)));
  const next = () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const submit = async () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }

    setSubmitting(true);
    try {
      const payload = {
        title: f.title,
        type: f.type,
        // null (not undefined) so clearing these on an edit clears them.
        builder: f.builder.trim() || null,
        possessionStatus: f.possessionStatus || null,
        launchDate: f.launchDate || null,
        district: f.district, city: f.city, locality: f.locality || undefined,
        address: f.address || undefined,
        contactPhone: listingPhone(f, existing) || undefined,
        // An older project's separate WhatsApp number stays unless the contact changed.
        whatsappPhone: (existing?.whatsappPhone && f.customerPhone === (existing.contactPhone || "")
          ? existing.whatsappPhone : listingPhone(f, existing)) || undefined,
        aboutUs: f.aboutUs || undefined,
        totalUnits: f.totalUnits ? Number(f.totalUnits) : undefined,
        availableUnits: f.availableUnits ? Number(f.availableUnits) : undefined,
        // null (not undefined) so clearing the field on an edit clears it.
        unitPrice: f.unitPrice !== "" ? Number(f.unitPrice) : null,
        priceUnit: f.unitPrice !== "" ? f.priceUnit : null,
        plots: f.plots.filter((p) => p.siteNumber?.trim()),
        nearbyAreas: f.nearbyAreas.length ? f.nearbyAreas : undefined,
        mapLat: f.mapLat ? Number(f.mapLat) : undefined,
        mapLng: f.mapLng ? Number(f.mapLng) : undefined,
        loanAvailable: f.loanAvailable,
        videoUrl: f.videoUrl || undefined,
        images: f.images,
        amenities: f.amenities,
        description: f.description || undefined,
      };
      if (f.modStatus) payload.status = f.modStatus;
      payload.featured = f.modFeatured;
      payload.verified = f.modVerified;

      if (isEdit) await adminApi.updateListing("project", existing.id, payload);
      else await adminApi.createListing("project", payload);

      toast(isEdit ? "Project updated" : "Project published", "success");
      onDone?.();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not save project", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={scrollAnchor} className="space-y-6">
      {/* Step title */}
      <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 p-3 sm:p-6 -mx-1 rounded-t-2xl">
        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">{STEPS[step]}</h2>
      </div>

      {/* Content */}
      <div className="space-y-6 sm:space-y-8 px-1">
        {step === 0 && (
          <div className="space-y-8">
            <CustomerContactField value={f.customerPhone} onChange={(v) => set("customerPhone", v)} />
            <FormBlock icon={Building2} title="Project Basics" desc="Project name, type, developer and possession.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Project Title *" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Marina Cove Residences" />
                {lockedType && !isEdit ? (
                  <Input label="Project Type" value={lockedType} disabled readOnly />
                ) : (
                  <Select label="Project Type *" value={f.type} onChange={(e) => set("type", e.target.value)}
                  options={projectTypes.map((t) => ({ value: t.name, label: bilingualLabel(t) }))} />
                )}
                <Input label="Developer Name" value={f.builder} onChange={(e) => set("builder", e.target.value)}
                  placeholder="e.g. Red House Developers" />
                <Select label="Possession Status" value={f.possessionStatus} onChange={(e) => set("possessionStatus", e.target.value)}
                  options={[{ value: "", label: "Select status" }, ...PROJECT_POSSESSION_OPTIONS]} />
                <Input label="Launch Date" type="date" value={f.launchDate} onChange={(e) => set("launchDate", e.target.value)} />
              </div>
            </FormBlock>

            <FormBlock icon={MapPin} title="Location" desc="District, city, address and map pin.">
              <div className="space-y-4">
                <LocationSelects value={f} onChange={(patch) => setF((s) => ({ ...s, ...patch }))} />
                <div className="pt-3 border-t border-slate-100">
                  <Input label="Street Address (optional)" value={f.address} onChange={(e) => set("address", e.target.value)} placeholder="Landmark / Street" />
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


            <FormBlock icon={IndianRupee} title="Unit Price" desc="Price per area unit, e.g. ₹ 1,50,000 per Cent.">
              <UnitPriceInput
                amount={f.unitPrice}
                unit={f.priceUnit}
                onAmount={(v) => set("unitPrice", v)}
                onUnit={(v) => set("priceUnit", v)}
              />
            </FormBlock>

            <FormBlock icon={LayoutGrid} title="Sites / Plots" desc="Total and available site counts, plus each individual site for the plot map.">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="No. of Sites" type="number" min={0} value={f.totalUnits}
                    onChange={(e) => set("totalUnits", e.target.value)} placeholder="e.g. 50" />
                  <Input label="Available Sites" type="number" min={0} value={f.availableUnits}
                    onChange={(e) => set("availableUnits", e.target.value)} placeholder="e.g. 32" />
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
            <FormBlock icon={Camera} title={`Project Photos (up to ${MAX_PHOTOS})`} desc="Elevation shots, layout plans, amenities and site progress.">
              <ImageUploader images={f.images} onChange={(v) => set("images", v)} min={0} max={MAX_PHOTOS} />
            </FormBlock>

            <FormBlock icon={FileText} title="Video Tour (Optional)" desc="Paste a YouTube link for a walkthrough.">
              <Input label="YouTube Link" value={f.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} placeholder="https://youtube.com/watch?v=..." />
            </FormBlock>

            <FormBlock icon={Sparkles} title="Amenities & Facilities" desc="Furniture is chosen per site, in Sites / Plots.">
              <AmenitiesPicker excludeGroup="furniture" selected={f.amenities} onChange={(v) => set("amenities", v)} />
            </FormBlock>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-8">
            <FormBlock icon={IndianRupee} title="Financing" desc="Is home-loan facility available for buyers?">
              <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer hover:border-blue-300">
                <input type="checkbox" checked={f.loanAvailable} onChange={(e) => set("loanAvailable", e.target.checked)} className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                <div>
                  <div className="text-sm font-bold text-slate-900">Home loan available</div>
                  <div className="text-xs text-slate-500">Bank tie-ups / pre-approved loan options.</div>
                </div>
              </label>
            </FormBlock>

            <FormBlock icon={Building2} title="About Us" desc="Short introduction to the builder or promoter behind this project.">
              <textarea
                value={f.aboutUs}
                onChange={(e) => set("aboutUs", e.target.value)}
                rows={4}
                placeholder="Years in business, completed projects, certifications…"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
              />
            </FormBlock>

            <FormBlock icon={FileText} title="Description" desc="Kept last so photos and amenities frame the write-up.">
              <textarea
                value={f.description}
                onChange={(e) => set("description", e.target.value)}
                rows={7}
                placeholder="Project vision, USP, connectivity, upcoming infrastructure, completion timelines…"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
              />
            </FormBlock>

            <FormBlock icon={CheckCircle2} title="Moderation" desc="Admin-only controls. Listings publish immediately by default.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Status" value={f.modStatus} onChange={(e) => set("modStatus", e.target.value)}
                  options={[
                    { value: "", label: "Default (active)" },
                    { value: "draft", label: "Draft" },
                    { value: "pending", label: "Pending" },
                    { value: "active", label: "Active" },
                    { value: "rejected", label: "Rejected" },
                    { value: "expired", label: "Expired" },
                  ]} />
                <div className="flex flex-col justify-end gap-2">
                  <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={f.modFeatured} onChange={(e) => set("modFeatured", e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                    Featured
                  </label>
                  <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={f.modVerified} onChange={(e) => set("modVerified", e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                    Verified
                  </label>
                </div>
              </div>
            </FormBlock>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-slate-100 bg-slate-50 -mx-1 px-3 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4 rounded-b-2xl">
        <button type="button" onClick={prev}
          className="inline-flex items-center gap-2 h-10 sm:h-11 px-3.5 sm:px-5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition shadow-sm">
          <ArrowLeft className="w-4 h-4" /> {step === 0 ? "Cancel" : "Previous Step"}
        </button>

        {step === STEPS.length - 1 ? (
          <button type="button" onClick={submit} disabled={submitting}
            className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-600/25 transition disabled:opacity-60">
            {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving…</> : <>{isEdit ? "Save Changes" : "Publish Project"} <ArrowRight className="w-5 h-5" /></>}
          </button>
        ) : (
          <button type="button" onClick={next}
            className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-blue-600/25 transition">
            Continue <ArrowRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}

function FormBlock({ icon: Icon, title, desc, children }) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-start gap-3 sm:gap-3.5 pb-4 border-b border-slate-100">
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-slate-900">{title}</h3>
          {desc && <p className="text-xs text-slate-500 mt-0.5">{desc}</p>}
        </div>
      </div>
      <div>{children}</div>
    </div>
  );
}
