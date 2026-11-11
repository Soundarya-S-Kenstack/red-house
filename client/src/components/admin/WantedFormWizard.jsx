import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Shield, Sparkles, MapPin, IndianRupee, User, FileText, Building2, X } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import Chip from "../common/Chip";
import MultiLocationPicker from "../postproperty/MultiLocationPicker";
import AmenitiesPicker from "../postproperty/AmenitiesPicker";
import FacingMultiPicker from "../postproperty/FacingMultiPicker";
import { adminApi } from "../../lib/adminApi";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { cn } from "../../lib/cn";
import { FURNISHING_OPTIONS, TENANT_TYPE_OPTIONS, bilingualLabel, splitFacing } from "../../lib/bilingual";
import { useScrollToTop } from "../../hooks/useScrollToTop";
import { emptyDraft, locationPayload, locationsOf, withDraft } from "../../lib/wantedLocations";

/**
 * Admin "Wanted" requirement editor — mirrors the public Wanted wizard
 * (components/postproperty/WantedWizard.jsx), which in turn mirrors
 * SellRentWizard's field set except Photos, Video Tour and Map Pin Location
 * (a requirement describes what someone is looking for, not a property that
 * exists to photograph or pin on a map).
 *
 *   Step 1: Contact, Category & Preferred Location
 *   Step 2: Budget, Furnishing & Requirement Details
 *
 * Differences from the public wizard, all deliberate:
 *   - Contact fields are entered by hand instead of using AgentDetailsStep,
 *     which prefills from the logged-in user. An admin posts on behalf of the
 *     person who called in, so prefilling the admin's own details is wrong.
 *   - Contact consent is not forced: the admin is recording a request that was
 *     already made to them, rather than collecting consent from a web visitor.
 *   - Supports edit mode by seeding from an existing listing.
 */


const emptyForm = {
  wantedFor: "buy",
  category: "residential", type: "", typeId: "", subcategory: "",
  locations: [], locDraft: emptyDraft,
  address: "",
  nearbyAreas: [], nearbyInput: "",
  budgetMin: "", budgetMax: "", facing: [], description: "",
  area: "", areaUnit: "sqft",
  tenantType: "any", maintenanceIncluded: true, maintenanceAmount: "",
  furnishing: "Semi-Furnished",
  amenities: [], title: "",
  contactName: "", contactPhone: "", contactEmail: "",
};

const STEPS = ["Contact & Location", "Budget & Requirement"];

function seedFromExisting(row) {
  if (!row) return emptyForm;
  const agent = row.agent || {};
  return {
    ...emptyForm,
    wantedFor: row.wantedFor || row.wanted_for || "buy",
    category: row.category || "residential",
    type: row.type || row.propertyType || "",
    typeId: row.typeId || row.property_type_id || "",
    subcategory: row.subcategory || "",
    // Posts older than multi-city support carry only district / city /
    // locality (or a `localities` list for one city); locationsOf folds every
    // shape into the picker's list so an edit doesn't wipe any of them.
    locations: locationsOf(row),
    address: row.address || "",
    nearbyAreas: Array.isArray(row.nearbyAreas)
      ? row.nearbyAreas
      : (row.nearbyAreas || row.nearby_areas || "").split(",").map((s) => s.trim()).filter(Boolean),
    budgetMin: row.budgetMin ?? row.budget_min ?? "",
    budgetMax: row.budgetMax ?? row.budget_max ?? "",
    facing: splitFacing(row.facing),
    description: row.description || "",
    area: row.area ?? row.areaMin ?? row.area_min ?? "",
    areaUnit: row.areaUnit || row.area_unit || "sqft",
    tenantType: row.tenantType || row.tenant_type || "any",
    maintenanceIncluded: row.maintenanceIncluded ?? row.maintenance_included ?? true,
    maintenanceAmount: row.maintenanceAmount ?? row.maintenance_amount ?? "",
    furnishing: row.furnishing || "Semi-Furnished",
    amenities: (row.amenities || []).map((a) => (typeof a === "string" ? a : a.code)).filter(Boolean),
    title: row.title || "",
    contactName: agent.name || row.contactName || "",
    contactPhone: agent.phone || row.contactPhone || "",
    contactEmail: agent.email || row.contactEmail || "",
  };
}

export default function WantedFormWizard({ existing = null, onDone, onCancel }) {
  const isEdit = !!existing;
  const [step, setStep] = useState(0);
  const [f, setF] = useState(() => seedFromExisting(existing));
  const [propertyTypes, setPropertyTypes] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [areaUnits, setAreaUnits] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const resolvedTypeId = f.typeId
    || (f.type ? propertyTypes.find((t) => t.name === f.type)?.id || "" : "");

  // Scrolls the real scroll owner after layout — `window.scrollTo` alone is a
  // no-op here, see the hook.
  const scrollAnchor = useScrollToTop(step);
  useEffect(() => { api.get("/master/area-units").then((u) => { if (u?.length) setAreaUnits(u); }).catch(() => {}); }, []);

  useEffect(() => {
    api.get("/master/property-types", { category: f.category })
      .then((rows) => setPropertyTypes(Array.isArray(rows) ? rows : []))
      .catch(() => setPropertyTypes([]));
  }, [f.category]);

  useEffect(() => {
    if (!resolvedTypeId) return;
    api.get("/master/property-types", { parentId: resolvedTypeId })
      .then((rows) => setSubcategories(Array.isArray(rows) ? rows : []))
      .catch(() => setSubcategories([]));
  }, [resolvedTypeId]);

  const selectCategory = (category) =>
    setF((s) => ({ ...s, category, type: "", typeId: "", subcategory: "" }));

  const selectType = (e) => {
    const name = e.target.value;
    const chosen = propertyTypes.find((t) => t.name === name);
    setF((s) => ({ ...s, type: name, typeId: chosen ? chosen.id : "", subcategory: "" }));
  };

  const addNearby = () => {
    const val = (f.nearbyInput || "").trim();
    if (!val) return;
    if (f.nearbyAreas.includes(val)) { set("nearbyInput", ""); return; }
    setF((s) => ({ ...s, nearbyAreas: [...s.nearbyAreas, val], nearbyInput: "" }));
  };
  const removeNearby = (v) => setF((s) => ({ ...s, nearbyAreas: s.nearbyAreas.filter((x) => x !== v) }));

  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0:
        if (!f.contactName?.trim()) errors.push("Contact name is required");
        if (!/^[6-9]\d{9}$/.test(f.contactPhone || "")) errors.push("Enter a valid 10-digit Indian mobile number");
        if (!f.type) errors.push("Select a property type");
        if (!withDraft(f.locations, f.locDraft).length) errors.push("Add at least one preferred location");
        break;
      case 1:
        if (!f.area) errors.push("Enter total area");
        if (!f.description?.trim()) errors.push("Requirement description is required");
        break;
    }
    return errors;
  };

  const prev = () => (step === 0 ? onCancel?.() : setStep((s) => Math.max(0, s - 1)));
  const next = () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }
    // A district + city picked but never added still counts as a location.
    if (step === 0) setF((s) => ({ ...s, locations: withDraft(s.locations, s.locDraft), locDraft: emptyDraft }));
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const submit = async () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }

    setSubmitting(true);
    try {
      const payload = {
        listingType: "wanted",
        wantedFor: f.wantedFor,
        category: f.category,
        type: f.type,
        subcategory: f.subcategory || undefined,
        title: f.title || undefined,
        ...locationPayload(f.locations),
        address: f.address || undefined,
        nearbyAreas: f.nearbyAreas.length ? f.nearbyAreas : undefined,
        budgetMin: f.budgetMin ? Number(f.budgetMin) : undefined,
        budgetMax: f.budgetMax ? Number(f.budgetMax) : undefined,
        facing: f.facing.length ? f.facing.join(", ") : undefined,
        description: f.description,
        area: Number(f.area), areaUnit: f.areaUnit,
        tenantType: f.wantedFor === "rent_lease" ? f.tenantType : undefined,
        maintenanceIncluded: f.wantedFor === "rent_lease" ? f.maintenanceIncluded : undefined,
        maintenanceAmount: f.wantedFor === "rent_lease" && !f.maintenanceIncluded && f.maintenanceAmount ? Number(f.maintenanceAmount) : undefined,
        furnishing: f.furnishing,
        amenities: f.amenities,
        agent: {
          postedBy: "owner",
          name: f.contactName,
          phone: f.contactPhone,
          email: f.contactEmail || undefined,
          contactConsent: true,
        },
      };

      if (isEdit) await adminApi.updateListing("property", existing.id, payload);
      else await adminApi.createListing("property", payload);

      toast(isEdit ? "Requirement updated" : "Requirement published", "success");
      onDone?.();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not save requirement", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={scrollAnchor} className="space-y-6">
      {/* Step title */}
      <div className="border-b border-slate-100 bg-gradient-to-r from-amber-50/60 via-white to-orange-50/40 p-3 sm:p-6 -mx-1 rounded-t-2xl">
        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">{STEPS[step]}</h2>
      </div>

      {/* Content */}
      <div className="space-y-6 sm:space-y-8 px-1">
        {step === 0 && (
          <div className="space-y-8">
            <FormBlock icon={User} title="Contact Details" desc="The person who made this request. Owners and channel partners will use these details to reach them.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Contact Name *" value={f.contactName} onChange={(e) => set("contactName", e.target.value)} placeholder="e.g. Ramesh Kumar" />
                <Input label="Mobile Number *" value={f.contactPhone} onChange={(e) => set("contactPhone", e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit mobile" inputMode="numeric" />
                <Input label="Email (optional)" type="email" value={f.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} placeholder="name@example.com" wrapperClassName="sm:col-span-2" />
              </div>
            </FormBlock>

            <FormBlock icon={Sparkles} title="Requirement Type & Category" desc="Are they buying or renting?">
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { v: "buy", label: "Looking to Buy", desc: "Purchase property outright" },
                    { v: "rent_lease", label: "Looking to Rent / Lease", desc: "Monthly rental or long lease" },
                  ].map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      onClick={() => set("wantedFor", o.v)}
                      className={cn(
                        "text-left p-4 rounded-2xl border-2 transition-all",
                        f.wantedFor === o.v
                          ? "border-amber-500 bg-amber-50/60 shadow-sm"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      )}
                    >
                      <div className={cn("text-sm font-bold", f.wantedFor === o.v ? "text-amber-900" : "text-slate-900")}>{o.label}</div>
                      <div className="text-xs text-slate-500 mt-1">{o.desc}</div>
                    </button>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Category</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[["residential", "Residential"], ["commercial", "Commercial"]].map(([v, label]) => (
                      <Chip key={v} active={f.category === v} onClick={() => selectCategory(v)} className="justify-center">{label}</Chip>
                    ))}
                  </div>
                </div>
              </div>
            </FormBlock>

            <FormBlock icon={Building2} title="Property Type" desc="Select the type and optional sub-category they're looking for.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Property Type *" value={f.type} onChange={selectType}
                  options={[{ value: "", label: "Select property type" }, ...propertyTypes.map((t) => ({ value: t.name, label: bilingualLabel(t) }))]} />
                <Select label="Sub-Category" value={f.subcategory} onChange={(e) => set("subcategory", e.target.value)}
                  disabled={!resolvedTypeId}
                  options={[
                    { value: "", label: resolvedTypeId ? (subcategories.length ? "Select sub-category" : "No sub-categories") : "Select type first" },
                    ...subcategories.map((c) => ({ value: c.name, label: bilingualLabel(c) })),
                  ]} />
                <Input label="Listing Title (optional)" value={f.title} onChange={(e) => set("title", e.target.value)} wrapperClassName="sm:col-span-2" />
              </div>
            </FormBlock>

            <FormBlock icon={MapPin} title="Preferred Locations" desc="Add every district and city where they are looking.">
              <div className="space-y-4">
                <MultiLocationPicker
                  locations={f.locations}
                  draft={f.locDraft}
                  onLocationsChange={(v) => set("locations", v)}
                  onDraftChange={(v) => set("locDraft", v)}
                />
                <div className="pt-3 border-t border-slate-100">
                  <Input label="Street Address (optional)" value={f.address} onChange={(e) => set("address", e.target.value)} />
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Nearby Areas / Landmarks</label>
                  <div className="flex gap-2">
                    <input
                      value={f.nearbyInput}
                      onChange={(e) => set("nearbyInput", e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addNearby(); } }}
                      placeholder="e.g. Anna Nagar, Central Bus Stand"
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none"
                    />
                    <button type="button" onClick={addNearby} className="px-4 rounded-lg bg-amber-600 text-white text-sm font-bold hover:bg-amber-700">Add</button>
                  </div>
                  {f.nearbyAreas.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {f.nearbyAreas.map((n) => (
                        <span key={n} className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 text-xs font-semibold px-3 py-1.5 rounded-full">
                          {n}
                          <button type="button" onClick={() => removeNearby(n)} className="hover:text-amber-900"><X className="w-3 h-3" /></button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </FormBlock>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-8">
            <FormBlock icon={FileText} title="Area & Dimensions" desc="Enter the area they're looking for along with measurement units.">
              <div className="grid grid-cols-2 gap-3">
                <Input label="Total Area *" type="number" value={f.area} onChange={(e) => set("area", e.target.value)} placeholder="e.g. 1500" />
                <Select label="Measurement Unit" value={f.areaUnit} onChange={(e) => set("areaUnit", e.target.value)}
                  options={areaUnits.map((u) => ({ value: u.code, label: bilingualLabel(u) }))} />
              </div>
            </FormBlock>

            <FormBlock icon={IndianRupee} title="Budget Range" desc="Specify min and max budget expectations.">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label="Min Budget (₹)" type="number" value={f.budgetMin} onChange={(e) => set("budgetMin", e.target.value)} placeholder="e.g. 5000000" />
                <Input label="Max Budget (₹)" type="number" value={f.budgetMax} onChange={(e) => set("budgetMax", e.target.value)} placeholder="e.g. 8000000" />
              </div>
            </FormBlock>

            <FormBlock icon={Building2} title="Furnishing & Orientation" desc="Any furnishing or facing preference.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Furnishing" value={f.furnishing} onChange={(e) => set("furnishing", e.target.value)}
                  options={FURNISHING_OPTIONS} />
              </div>
              <div className="mt-4">
                <FacingMultiPicker value={f.facing} onChange={(v) => set("facing", v)} />
              </div>
            </FormBlock>

            <FormBlock icon={FileText} title="Detailed Requirement" desc="Any specific details about the requirement.">
              <textarea
                className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-amber-500 min-h-[140px] shadow-sm"
                value={f.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="e.g. Looking for a 2 or 3 BHK apartment near Adyar / Velachery with lift and parking, ready to move within 1 month."
              />
            </FormBlock>

            {f.wantedFor === "rent_lease" && (
              <FormBlock icon={User} title="Tenant & Maintenance Preferences" desc="Define tenant rules and maintenance fee inclusions.">
                <div className="space-y-4">
                  <Select label="Preferred Tenant Category" value={f.tenantType} onChange={(e) => set("tenantType", e.target.value)}
                    options={TENANT_TYPE_OPTIONS} />
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">Maintenance Charges</label>
                    <div className="flex gap-2">
                      <Chip active={f.maintenanceIncluded} onClick={() => set("maintenanceIncluded", true)}>Included in rent</Chip>
                      <Chip active={!f.maintenanceIncluded} onClick={() => set("maintenanceIncluded", false)}>Extra / Excluded</Chip>
                    </div>
                    {!f.maintenanceIncluded && (
                      <Input label="Monthly Maintenance Amount (₹)" type="number" value={f.maintenanceAmount} onChange={(e) => set("maintenanceAmount", e.target.value)} placeholder="e.g. 2000" />
                    )}
                  </div>
                </div>
              </FormBlock>
            )}

            <FormBlock icon={Sparkles} title="Amenities & Facilities" desc="Select from Society and Furniture amenities.">
              <AmenitiesPicker selected={f.amenities} onChange={(v) => set("amenities", v)} />
            </FormBlock>

            <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-5 flex items-start gap-4 shadow-sm">
              <Shield className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 leading-relaxed">
                This requirement will be published <span className="font-extrabold text-amber-950">instantly</span>. Matching property sellers and channel partners across Tamil Nadu can view it and make contact.
              </div>
            </div>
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
            className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-amber-600/25 transition disabled:opacity-60">
            {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving…</> : <>{isEdit ? "Save Changes" : "Publish Requirement"} <ArrowRight className="w-5 h-5" /></>}
          </button>
        ) : (
          <button type="button" onClick={next}
            className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-amber-600/25 transition">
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
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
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
