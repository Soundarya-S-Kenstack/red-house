import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Shield, Sparkles, MapPin, IndianRupee, FileText, Building2, User, X } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import Chip from "../common/Chip";
import MultiLocationPicker from "./MultiLocationPicker";
import AmenitiesPicker from "./AmenitiesPicker";
import CustomerContactField from "./CustomerContactField";
import { CUSTOMER_PHONE_INVALID, isMobile } from "../../hooks/useAccountContact";
import FacingMultiPicker from "./FacingMultiPicker";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { useAuth } from "../../hooks/useAuth";
import { cn } from "../../lib/cn";
import { FURNISHING_OPTIONS, TENANT_TYPE_OPTIONS, bilingualLabel } from "../../lib/bilingual";
import { useScrollToTop } from "../../hooks/useScrollToTop";
import { isLandType } from "../../lib/format";
import { emptyDraft, locationPayload, withDraft } from "../../lib/wantedLocations";
import { FormBlock, WIZARD_CARD, WIZARD_HEADER, WIZARD_BODY, WIZARD_STEP, WIZARD_FOOTER } from "./WizardShell";
import { forEdit, seedWanted } from "../../lib/editSeed";


const emptyForm = {
  wantedFor: "buy", category: "residential", type: "", typeId: "", subcategory: "",
  // Preferred locations ({district, city, locality}), primary first, plus the
  // one being composed in the picker.
  locations: [], locDraft: emptyDraft,
  address: "",
  nearbyAreas: [], nearbyInput: "",
  facing: [],
  description: "",
  area: "", areaUnit: "sqft",
  // Land / Site only: preferred plot length and width in feet.
  plotLength: "", plotWidth: "",
  budgetMin: "", budgetMax: "",
  tenantType: "any", maintenanceIncluded: true, maintenanceAmount: "",
  furnishing: "Semi-Furnished",
  amenities: [], title: "",
  agent: {
    postedBy: "owner", name: "", phone: "", email: "",
    agencyName: "", specialization: "Residential", licenseNo: "", reraId: "",
    contactConsent: false,
  },
};

/**
 * Wanted requirement wizard — same field set as SellRentWizard (Property
 * Info, Pricing & Furnishing) except Photos, Video Tour and Map Pin Location,
 * which don't make sense for a requirement nobody has toured yet. Kept as a
 * 2-step flow (no separate contact step — contact comes straight from the
 * signed-in channel partner's account, see the effect below).
 */
export default function WantedWizard({ onDone, onBack, existing }) {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [f, setF] = useState(() => (existing ? seedWanted(existing, emptyForm) : emptyForm));
  // Edit mode (My Listings → Edit): same form, filled from the listing, saved
  // with PUT. forEdit turns "left empty" into an explicit clear.
  const isEdit = !!existing;
  const save = (path, body) => (isEdit ? api.put(`${path}/${existing.id}`, forEdit(body)) : api.post(path, body));
  const [propertyTypes, setPropertyTypes] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [areaUnits, setAreaUnits] = useState([]);

  // Scrolls the real scroll owner after layout — `window.scrollTo` alone is a
  // no-op here, see the hook.
  const scrollAnchor = useScrollToTop(step);
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const steps = ["Preferred Location", "Budget & Requirement"];
  const isLand = isLandType(f.type) || isLandType(f.subcategory);

  useEffect(() => { api.get("/master/area-units").then((u) => { if (u?.length) setAreaUnits(u); }).catch(() => {}); }, []);

  useEffect(() => {
    api.get("/master/property-types", { category: f.category })
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        setPropertyTypes(list);
        // Edit: the listing gives the type by name; its id drives the sub-category list.
        setF((s) => (s.type && !s.typeId ? { ...s, typeId: list.find((t) => t.name === s.type)?.id || "" } : s));
      })
      .catch(() => setPropertyTypes([]));
  }, [f.category]);

  useEffect(() => {
    if (!f.typeId) return;
    api.get("/master/property-types", { parentId: f.typeId })
      .then((rows) => setSubcategories(Array.isArray(rows) ? rows : []))
      .catch(() => setSubcategories([]));
  }, [f.typeId]);

  const selectCategory = (category) => {
    setSubcategories([]);
    setF((s) => ({ ...s, category, type: "", typeId: "", subcategory: "" }));
  };

  const selectType = (e) => {
    const name = e.target.value;
    const chosen = propertyTypes.find((t) => t.name === name);
    setSubcategories([]);
    setF((s) => ({ ...s, type: name, typeId: chosen ? chosen.id : "", subcategory: "" }));
  };

  const addNearby = () => {
    const val = (f.nearbyInput || "").trim();
    if (!val) return;
    if (f.nearbyAreas.includes(val)) { set("nearbyInput", ""); return; }
    setF((s) => ({ ...s, nearbyAreas: [...s.nearbyAreas, val], nearbyInput: "" }));
  };
  const removeNearby = (v) => setF((s) => ({ ...s, nearbyAreas: s.nearbyAreas.filter((x) => x !== v) }));

  // Super Admin only: the customer this requirement is posted for.
  const [customerPhone, setCustomerPhone] = useState((user?.role === "super_admin" && existing?.contactPhone) || "");

  // Contact step dropped from the UI — the poster is always a signed-in
  // channel partner here (route is behind RequireAgent), so contact details
  // come straight from their account instead of being re-entered.
  useEffect(() => {
    if (!user) return;
    set("agent", {
      ...f.agent,
      postedBy: "agent",
      name: user.name || "",
      phone: user.phone || "",
      email: user.email || "",
      contactConsent: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const prev = () => (step === 0 ? onBack() : setStep((s) => Math.max(0, s - 1)));

  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0: {
        if (customerPhone && !isMobile(customerPhone)) errors.push(CUSTOMER_PHONE_INVALID);
        if (!f.type) errors.push("Select a property type");
        if (!withDraft(f.locations, f.locDraft).length) errors.push("Add at least one preferred location");
        break;
      }
      case 1:
        if (!f.area) errors.push("Enter total area");
        if (!f.description?.trim()) errors.push("Requirement description is required");
        break;
    }
    return errors;
  };

  const next = () => {
    const errors = validateStep();
    if (errors.length) {
      toast(errors.join(" • "), "danger");
      return;
    }
    // A district + city picked but never added still counts as a location.
    if (step === 0) setF((s) => ({ ...s, locations: withDraft(s.locations, s.locDraft), locDraft: emptyDraft }));
    setStep((s) => Math.min(steps.length - 1, s + 1));
  };

  const trySubmit = () => {
    const errors = validateStep();
    if (errors.length) {
      toast(errors.join(" • "), "danger");
      return;
    }
    submit();
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      const created = await save("/properties", {
        listingType: "wanted",
        wantedFor: f.wantedFor,
        category: f.category,
        type: f.type,
        subcategory: f.subcategory || undefined,
        title: f.title || undefined,
        // The primary location fills district / city / locality (filters and
        // agent matching read those); the server keeps the full list too.
        ...locationPayload(f.locations),
        address: f.address || undefined,
        nearbyAreas: f.nearbyAreas.length ? f.nearbyAreas : undefined,
        facing: f.facing.length ? f.facing.join(", ") : undefined,
        description: f.description,
        area: Number(f.area), areaUnit: f.areaUnit,
        plotLength: isLand && f.plotLength ? Number(f.plotLength) : undefined,
        plotWidth: isLand && f.plotWidth ? Number(f.plotWidth) : undefined,
        budgetMin: f.budgetMin ? Number(f.budgetMin) : undefined,
        budgetMax: f.budgetMax ? Number(f.budgetMax) : undefined,
        tenantType: f.wantedFor === "rent_lease" ? f.tenantType : undefined,
        maintenanceIncluded: f.wantedFor === "rent_lease" ? f.maintenanceIncluded : undefined,
        maintenanceAmount: f.wantedFor === "rent_lease" && !f.maintenanceIncluded && f.maintenanceAmount ? Number(f.maintenanceAmount) : undefined,
        furnishing: f.furnishing,
        amenities: f.amenities,
        agent: customerPhone ? { ...f.agent, phone: customerPhone } : f.agent,
      });
      onDone(created);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not submit requirement", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={scrollAnchor} className="max-w-4xl mx-auto space-y-4 pb-10 sm:pb-16">
      {/* ── UNIFIED FORM CARD CONTAINER ─────────────────────────────────── */}
      <div className={WIZARD_CARD}>

        {/* Step title */}
        <div className={WIZARD_HEADER}>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">{steps[step]}</h2>
        </div>

        {/* Content */}
        <div className={WIZARD_BODY}>
          {step === 0 && (
            <div className={WIZARD_STEP}>
              <CustomerContactField value={customerPhone} onChange={setCustomerPhone} />
              <FormBlock tint="amber" icon={Sparkles} title="Requirement Type & Category">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { v: "buy", label: "Looking to Buy" },
                      { v: "rent_lease", label: "Looking to Rent / Lease" },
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

              <FormBlock tint="amber" icon={Building2} title="Property Type">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Property Type *" value={f.type} onChange={selectType}
                    options={[{ value: "", label: "Select property type" }, ...propertyTypes.map((t) => ({ value: t.name, label: bilingualLabel(t) }))]} />
                  <Select label="Sub-Category" value={f.subcategory} onChange={(e) => set("subcategory", e.target.value)}
                    disabled={!f.typeId}
                    options={[
                      { value: "", label: f.typeId ? (subcategories.length ? "Select sub-category" : "No sub-categories") : "Select type first" },
                      ...subcategories.map((c) => ({ value: c.name, label: bilingualLabel(c) })),
                    ]} />
                  <Input label="Listing Title (optional)" value={f.title} onChange={(e) => set("title", e.target.value)} wrapperClassName="sm:col-span-2" />
                </div>
              </FormBlock>

              <FormBlock tint="amber" icon={MapPin} title="Preferred Locations">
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
            <div className={WIZARD_STEP}>
              <FormBlock tint="amber" icon={FileText} title="Area & Dimensions">
                {/* Equal halves, and both controls carry a label so their
                    inputs sit on the same baseline. */}
                <div className="grid grid-cols-2 gap-3">
                  {isLand && (
                    <>
                      <Input label="Length (ft)" type="number" min={0} value={f.plotLength} onChange={(e) => set("plotLength", e.target.value)} />
                      <Input label="Width (ft)" type="number" min={0} value={f.plotWidth} onChange={(e) => set("plotWidth", e.target.value)} />
                    </>
                  )}
                  <Input label="Total Area *" type="number" value={f.area} onChange={(e) => set("area", e.target.value)} />
                  <Select label="Unit" value={f.areaUnit} onChange={(e) => set("areaUnit", e.target.value)}
                    options={areaUnits.map((u) => ({ value: u.code, label: bilingualLabel(u) }))} />
                </div>
              </FormBlock>

              <FormBlock tint="amber" icon={IndianRupee} title="Budget Range">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Min Budget (₹)" type="number" value={f.budgetMin} onChange={(e) => set("budgetMin", e.target.value)} />
                  <Input label="Max Budget (₹)" type="number" value={f.budgetMax} onChange={(e) => set("budgetMax", e.target.value)} />
                </div>
              </FormBlock>

              <FormBlock tint="amber" icon={Building2} title="Furnishing & Orientation">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Furnishing" value={f.furnishing} onChange={(e) => set("furnishing", e.target.value)}
                    options={FURNISHING_OPTIONS} />
                </div>
                <div className="mt-4">
                  <FacingMultiPicker value={f.facing} onChange={(v) => set("facing", v)} />
                </div>
              </FormBlock>

              {f.wantedFor === "rent_lease" && (
                <FormBlock tint="amber" icon={User} title="Tenant & Maintenance Preferences">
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
                        <Input label="Monthly Maintenance Amount (₹)" type="number" value={f.maintenanceAmount} onChange={(e) => set("maintenanceAmount", e.target.value)} />
                      )}
                    </div>
                  </div>
                </FormBlock>
              )}

              <FormBlock tint="amber" icon={Sparkles} title="Amenities & Facilities">
                <AmenitiesPicker selected={f.amenities} onChange={(v) => set("amenities", v)} />
              </FormBlock>

              <FormBlock tint="amber" icon={FileText} title="Detailed Requirement">
                <textarea
                  value={f.description}
                  onChange={(e) => set("description", e.target.value)}
                  rows={5}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none"
                />
              </FormBlock>

              <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-4 flex items-start gap-3">
                <Shield className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  Your requirement will be published <span className="font-extrabold text-amber-950">instantly</span>. Matching property sellers & brokers across Tamil Nadu can view your request and contact you.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={WIZARD_FOOTER}>
          <button
            type="button"
            onClick={prev}
            className="inline-flex items-center gap-2 h-10 sm:h-11 px-3.5 sm:px-5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">{step === 0 ? "Change Intent" : "Previous Step"}</span><span className="sm:hidden">Back</span>
          </button>

          {step === steps.length - 1 ? (
            <button
              type="button"
              onClick={trySubmit}
              disabled={submitting}
              className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-amber-600/25 transition disabled:opacity-60"
            >
              {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Publishing…</> : <>{isEdit ? "Save Changes" : "Publish Requirement"} <ArrowRight className="w-5 h-5" /></>}
            </button>
          ) : (
            <button
              type="button"
              onClick={next}
              className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-amber-600/25 transition"
            >
              Continue <ArrowRight className="w-5 h-5" />
            </button>
          )}
        </div>

      </div>
    </div>
  );
}

