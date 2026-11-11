import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Shield, Sparkles, MapPin, IndianRupee, Camera, User, Building2, FileText } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import Chip from "../common/Chip";
import LocationSelects from "./LocationSelects";
import AmenitiesPicker from "./AmenitiesPicker";
import ImageUploader from "./ImageUploader";
import AgentDetailsStep from "./AgentDetailsStep";
import MapPinPicker from "../common/MapPinPicker";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { formatDimensions, formatINR, isLandType } from "../../lib/format";
import { FURNISHING_OPTIONS, PROPERTY_AGE_LABELS, PROPERTY_AGE_OPTIONS, PROPERTY_POSSESSION_OPTIONS, TENANT_TYPE_OPTIONS, bilingualLabel } from "../../lib/bilingual";
import { cn } from "../../lib/cn";
import { usePropertyFacing } from "../../hooks/useMasterData";
import NearbyAreasEditor from "./NearbyAreasEditor";
import { useScrollToTop } from "../../hooks/useScrollToTop";

const MIN_PHOTOS = 0;
const MAX_PHOTOS = 5;

const emptyForm = {
  category: "residential", type: "", typeId: "", subcategory: "",
  districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "",
  address: "",
  nearbyAreas: [], nearbyInput: "", nearbyDistance: "", nearbyUnit: "km",
  mapLat: "", mapLng: "",
  // Coordinates of the district/city/locality currently selected, used only to
  // recentre the map pin. Never posted — every payload is built field by field.
  locationCoords: null,
  facing: "",
  description: "",
  area: "", areaUnit: "sqft",
  // Land / Site only: plot length and width in feet.
  plotLength: "", plotWidth: "",
  price: "", priceUnit: "total", negotiable: false,
  rentOrLease: "rent", monthlyRent: "", securityDeposit: "", leaseDeposit: "",
  tenantType: "any", maintenanceIncluded: true, maintenanceAmount: "",
  furnishing: "Semi-Furnished",
  // Buildings only (not land). Possession status is asked on sale listings.
  possessionStatus: "", propertyAge: "",
  amenities: [], images: [], videoUrl: "", title: "",
  agent: {
    postedBy: "owner", name: "", phone: "", email: "",
    agencyName: "", specialization: "Residential", licenseNo: "", reraId: "",
    // Ticked by default — the poster can still untick it on the last step.
    contactConsent: true,
  },
};

/**
 * Buy / Rent wizard — 4-step layout:
 *   Step 1: Property Info (Category+Type+Subcategory, Location, Nearby, Map)
 *   Step 2: Pricing & Furnishing (Area [+ Length/Width for land], Price/Rent, Furnishing, Facing)
 *   Step 3: Photos, Amenities & Description (description is the last field)
 *   Step 4: Channel Partner Details + Review & Publish
 */
export default function SellRentWizard({ mode, onDone, onBack }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState(emptyForm);

  // Scrolls the real scroll owner after layout — `window.scrollTo` alone is a
  // no-op here, see the hook.
  const scrollAnchor = useScrollToTop(step);
  const [propertyTypes, setPropertyTypes] = useState([]);
  const facingRows = usePropertyFacing();
  const [subcategories, setSubcategories] = useState([]);
  const [areaUnits, setAreaUnits] = useState([]);
  const [priceUnits, setPriceUnits] = useState([{ code: "total", name: "Total (Lump sum)" }]);
  const [submitting, setSubmitting] = useState(false);
  const toast = useUiStore((s) => s.showToast);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const steps = ["Property Info", "Pricing & Furnishing", "Photos & Description", "Contact & Publish"];
  const isLand = isLandType(f.type) || isLandType(f.subcategory);

  useEffect(() => {
    api.get("/master/property-types", { category: f.category })
      .then((rows) => setPropertyTypes(Array.isArray(rows) ? rows : []))
      .catch(() => setPropertyTypes([]));
  }, [f.category]);

  useEffect(() => {
    if (!f.typeId) { setSubcategories([]); return; }
    api.get("/master/property-types", { parentId: f.typeId })
      .then((rows) => setSubcategories(Array.isArray(rows) ? rows : []))
      .catch(() => setSubcategories([]));
  }, [f.typeId]);

  useEffect(() => {
    api.get("/master/area-units").then((u) => { if (u?.length) setAreaUnits(u); }).catch(() => {});
    api.get("/master/price-units").then((u) => { if (u?.length) setPriceUnits(u); }).catch(() => {});
  }, []);

  // Length × width fills in Total Area while the unit is sq.ft, so a land
  // poster doesn't have to multiply it out; any other unit is left alone.
  const setDimension = (k, v) =>
    setF((s) => {
      const next = { ...s, [k]: v };
      const l = Number(next.plotLength), w = Number(next.plotWidth);
      if (l > 0 && w > 0 && next.areaUnit === "sqft") next.area = String(Math.round(l * w * 100) / 100);
      return next;
    });

  const selectCategory = (category) =>
    setF((s) => ({ ...s, category, type: "", typeId: "", subcategory: "" }));

  const selectType = (e) => {
    const name = e.target.value;
    const chosen = propertyTypes.find((t) => t.name === name);
    setF((s) => ({ ...s, type: name, typeId: chosen ? chosen.id : "", subcategory: "" }));
  };

  const stepName = steps[step];
  const prev = () => (step === 0 ? onBack() : setStep((s) => Math.max(0, s - 1)));

  const validateStep = () => {
    const errors = [];
    switch (step) {
      case 0: {
        if (!f.type) errors.push("Select a property type");
        if (!f.district) errors.push("Select district");
        if (!f.city) errors.push("Select city");
        break;
      }
      case 1: {
        if (!f.area) errors.push("Enter total area");
        if (mode === "sell" && !f.price) errors.push("Enter expected price");
        if (mode === "rent") {
          if (f.rentOrLease === "rent" && !f.monthlyRent) errors.push("Enter monthly rent");
          if (f.rentOrLease === "lease" && !f.leaseDeposit) errors.push("Enter lease deposit");
        }
        break;
      }
      case 2:
        if (f.images.length > MAX_PHOTOS) errors.push(`Maximum ${MAX_PHOTOS} photos allowed`);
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

  const next = () => {
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }
    setStep((s) => Math.min(steps.length - 1, s + 1));
  };

  const submit = async () => {
    // The contact step is the last one, so it never goes through next() —
    // without this, name/phone/consent were never enforced and a listing
    // could publish with a phone like "12345".
    const errors = validateStep();
    if (errors.length) { toast(errors.join(" • "), "danger"); return; }
    setSubmitting(true);
    try {
      const created = await api.post("/properties", {
        listingType: mode === "sell" ? "buy" : "rent",
        category: f.category,
        type: f.type,
        subcategory: f.subcategory || undefined,
        title: f.title || undefined,
        district: f.district, city: f.city, locality: f.locality || undefined,
        address: f.address || undefined,
        nearbyAreas: f.nearbyAreas.length ? f.nearbyAreas : undefined,
        mapLat: f.mapLat ? Number(f.mapLat) : undefined,
        mapLng: f.mapLng ? Number(f.mapLng) : undefined,
        facing: f.facing || undefined,
        description: f.description || undefined,
        area: Number(f.area), areaUnit: f.areaUnit,
        plotLength: isLand && f.plotLength ? Number(f.plotLength) : undefined,
        plotWidth: isLand && f.plotWidth ? Number(f.plotWidth) : undefined,
        price: mode === "sell" ? Number(f.price) : undefined,
        priceUnit: mode === "sell" ? f.priceUnit : undefined,
        negotiable: mode === "sell" ? f.negotiable : undefined,
        rentOrLease: mode === "rent" ? f.rentOrLease : undefined,
        monthlyRent: mode === "rent" && f.rentOrLease === "rent" ? Number(f.monthlyRent) : undefined,
        securityDeposit: mode === "rent" && f.rentOrLease === "rent" && f.securityDeposit ? Number(f.securityDeposit) : undefined,
        leaseDeposit: mode === "rent" && f.rentOrLease === "lease" ? Number(f.leaseDeposit) : undefined,
        tenantType: mode === "rent" ? f.tenantType : undefined,
        maintenanceIncluded: mode === "rent" ? f.maintenanceIncluded : undefined,
        maintenanceAmount: mode === "rent" && !f.maintenanceIncluded && f.maintenanceAmount ? Number(f.maintenanceAmount) : undefined,
        furnishing: f.furnishing,
        possessionStatus: mode === "sell" && !isLand && f.possessionStatus ? f.possessionStatus : undefined,
        propertyAge: !isLand && f.propertyAge ? f.propertyAge : undefined,
        amenities: f.amenities,
        images: f.images,
        videoUrl: f.videoUrl || undefined,
        agent: f.agent,
      });
      onDone(created);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not submit listing", "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={scrollAnchor} className="max-w-4xl mx-auto space-y-4 sm:space-y-6 pb-20">
      <div className="rounded-none sm:rounded-3xl border-0 sm:border border-slate-200/80 bg-white shadow-none sm:shadow-xl sm:shadow-slate-900/5 overflow-hidden">

        {/* Step title */}
        <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 p-4 sm:p-8">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{stepName}</h2>
        </div>

        {/* Content */}
        <div className="p-1 sm:p-6 space-y-6 sm:space-y-8">
          {step === 0 && (
            <div className="space-y-8">
              <FormBlock icon={Building2} title="Classification & Property Type">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Category</label>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { v: "residential", label: "Residential" },
                        { v: "commercial", label: "Commercial" },
                      ].map((o) => (
                        <button
                          key={o.v}
                          type="button"
                          onClick={() => selectCategory(o.v)}
                          className={cn(
                            "text-left p-4 rounded-2xl border-2 transition-all duration-200",
                            f.category === o.v
                              ? "border-blue-600 bg-blue-50/60 shadow-sm ring-1 ring-blue-600/30"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          )}
                        >
                          <div className={cn("text-sm font-bold", f.category === o.v ? "text-blue-900" : "text-slate-900")}>{o.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 pt-2">
                    <Select label="Property Type *" value={f.type} onChange={selectType}
                      options={[{ value: "", label: "Select property type" }, ...propertyTypes.map((t) => ({ value: t.name, label: bilingualLabel(t) }))]} />
                    <Select label="Sub-Category" value={f.subcategory} onChange={(e) => set("subcategory", e.target.value)}
                      disabled={!f.typeId}
                      options={[
                        { value: "", label: f.typeId ? (subcategories.length ? "Select sub-category" : "No sub-categories") : "Select type first" },
                        ...subcategories.map((c) => ({ value: c.name, label: bilingualLabel(c) })),
                      ]} />
                    <Input label="Listing Title (optional)" value={f.title} onChange={(e) => set("title", e.target.value)} className="sm:col-span-2" />
                  </div>
                </div>
              </FormBlock>

              <FormBlock icon={MapPin} title="Location & Address">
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
            </div>
          )}

          {step === 1 && (
            <div className="space-y-8">
              <FormBlock icon={FileText} title="Area & Dimensions">
                {/* Equal halves, and both controls carry a label so their
                    inputs sit on the same baseline. */}
                <div className="grid grid-cols-2 gap-3">
                  {isLand && (
                    <>
                      <Input label="Length (ft)" type="number" min={0} value={f.plotLength} onChange={(e) => setDimension("plotLength", e.target.value)} />
                      <Input label="Width (ft)" type="number" min={0} value={f.plotWidth} onChange={(e) => setDimension("plotWidth", e.target.value)} />
                    </>
                  )}
                  <Input label="Total Area *" type="number" value={f.area} onChange={(e) => set("area", e.target.value)} />
                  <Select label="Unit" value={f.areaUnit} onChange={(e) => set("areaUnit", e.target.value)}
                    options={areaUnits.map((u) => ({ value: u.code, label: bilingualLabel(u) }))} />
                </div>
              </FormBlock>

              <FormBlock icon={IndianRupee} title={mode === "sell" ? "Expected Selling Price" : "Rent & Lease Terms"}>
                {mode === "sell" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="Expected Price (₹) *" type="number" value={f.price} onChange={(e) => set("price", e.target.value)} />
                      <Select label="Price Unit" value={f.priceUnit} onChange={(e) => set("priceUnit", e.target.value)}
                        options={priceUnits.map((u) => ({ value: u.code, label: bilingualLabel(u) }))} />
                    </div>
                    {f.price > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg inline-block">{formatINR(Number(f.price))}</p>
                      </div>
                    )}
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer pt-1">
                      <input type="checkbox" checked={f.negotiable} onChange={(e) => set("negotiable", e.target.checked)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4" />
                      Price is negotiable
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex gap-2">
                      <Chip active={f.rentOrLease === "rent"} onClick={() => set("rentOrLease", "rent")}>Monthly Rent</Chip>
                      <Chip active={f.rentOrLease === "lease"} onClick={() => set("rentOrLease", "lease")}>Long-term Lease</Chip>
                    </div>
                    {f.rentOrLease === "rent" ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input label="Monthly Rent (₹) *" type="number" value={f.monthlyRent} onChange={(e) => set("monthlyRent", e.target.value)} />
                        <Input label="Security Deposit (₹)" type="number" value={f.securityDeposit} onChange={(e) => set("securityDeposit", e.target.value)} />
                      </div>
                    ) : (
                      <Input label="Lease Deposit Amount (₹) *" type="number" value={f.leaseDeposit} onChange={(e) => set("leaseDeposit", e.target.value)} />
                    )}
                  </div>
                )}
              </FormBlock>

              <FormBlock icon={Building2} title="Furnishing & Orientation">
                <div className="space-y-4">
                  <Select label="Furnishing" value={f.furnishing} onChange={(e) => set("furnishing", e.target.value)}
                    options={FURNISHING_OPTIONS} />
                  <Select label="Facing Direction" value={f.facing} onChange={(e) => set("facing", e.target.value)}
                    options={[
                      { value: "", label: "Select facing" },
                      // From the property_facing master table rather than a
                      // hardcoded list, so a direction added in the admin
                      // panel appears here with its Tamil name.
                      ...facingRows.map((r) => ({ value: r.name, label: bilingualLabel(r) })),
                    ]} />
                  {!isLand && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {mode === "sell" && (
                        <Select label="Possession Status" value={f.possessionStatus} onChange={(e) => set("possessionStatus", e.target.value)}
                          options={[{ value: "", label: "Select status" }, ...PROPERTY_POSSESSION_OPTIONS]} />
                      )}
                      <Select label="Age of Property" value={f.propertyAge} onChange={(e) => set("propertyAge", e.target.value)}
                        options={[{ value: "", label: "Select age" }, ...PROPERTY_AGE_OPTIONS]} />
                    </div>
                  )}
                </div>
              </FormBlock>

              {mode === "rent" && (
                <FormBlock icon={User} title="Tenant & Maintenance Preferences">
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
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <FormBlock icon={Camera} title={`Property Photos (up to ${MAX_PHOTOS})`}>
                <ImageUploader images={f.images} onChange={(v) => set("images", v)} min={0} max={MAX_PHOTOS} />
              </FormBlock>

              <FormBlock icon={FileText} title="Video Tour (Optional)">
                <Input label="YouTube Link" value={f.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} />
              </FormBlock>

              <FormBlock icon={Sparkles} title="Amenities & Facilities">
                <AmenitiesPicker selected={f.amenities} onChange={(v) => set("amenities", v)} />
              </FormBlock>

              <FormBlock icon={FileText} title="Description">
                <textarea
                  value={f.description}
                  onChange={(e) => set("description", e.target.value)}
                  rows={5}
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
              <ReviewSummary f={f} mode={mode} priceUnits={priceUnits} isLand={isLand} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 bg-slate-50 px-4 sm:px-8 py-3 sm:py-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <button type="button" onClick={prev}
            className="inline-flex items-center gap-2 h-10 sm:h-11 px-3.5 sm:px-5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition shadow-sm">
            <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">{step === 0 ? "Change Intent" : "Previous Step"}</span><span className="sm:hidden">Back</span>
          </button>

          <div className="flex items-center gap-3">
            {step === steps.length - 1 ? (
              <button type="button" onClick={submit} disabled={submitting}
                className="inline-flex items-center gap-2 h-11 sm:h-12 px-4 sm:px-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-600/25 transition disabled:opacity-60">
                {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Publishing…</> : <>Publish Property <ArrowRight className="w-5 h-5" /></>}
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

function ReviewSummary({ f, mode, priceUnits, isLand }) {
  const priceUnitLabel = priceUnits.find((u) => u.code === f.priceUnit)?.name || f.priceUnit;
  const rows = [
    ["Posted by", f.agent.postedBy],
    ["Contact", `${f.agent.name || "—"} · ${f.agent.phone || "—"}`],
    ["Classification", f.category],
    ["Property type", f.subcategory ? `${f.type} / ${f.subcategory}` : f.type],
    ["Location", [f.locality, f.city, f.district].filter(Boolean).join(", ")],
    ["Address", f.address || "-"],
    ["Nearby areas", f.nearbyAreas.length ? f.nearbyAreas.join(", ") : "-"],
    ["Map pin", f.mapLat && f.mapLng ? `${f.mapLat}, ${f.mapLng}` : "-"],
    ["Facing", f.facing || "-"],
    ["Area", `${f.area} ${f.areaUnit}`],
  ];
  const dims = formatDimensions(f.plotLength, f.plotWidth);
  if (isLand && dims) rows.push(["Dimensions (L × W)", dims]);
  if (mode === "sell") {
    rows.push(["Price", f.price ? `${formatINR(Number(f.price))} (${priceUnitLabel})${f.negotiable ? " · negotiable" : ""}` : "-"]);
    rows.push(["Furnishing", f.furnishing]);
    if (!isLand) rows.push(["Possession", f.possessionStatus || "-"]);
  } else {
    rows.push(f.rentOrLease === "rent"
      ? ["Rent", `${formatINR(Number(f.monthlyRent || 0))}/mo · Deposit ${formatINR(Number(f.securityDeposit || 0))}`]
      : ["Lease", `Deposit ${formatINR(Number(f.leaseDeposit || 0))}`]);
    rows.push(["Furnishing", f.furnishing]);
    rows.push(["Tenant type", f.tenantType]);
    rows.push(["Maintenance", f.maintenanceIncluded ? "Included" : `${formatINR(Number(f.maintenanceAmount || 0))}/mo extra`]);
  }
  if (!isLand) rows.push(["Age of property", PROPERTY_AGE_LABELS[f.propertyAge] || "-"]);
  rows.push(["Amenities", f.amenities.length ? f.amenities.join(", ") : "None selected"]);
  rows.push(["Photos", `${f.images.length} uploaded`]);
  rows.push(["Video", f.videoUrl || "None"]);
  if (f.description) rows.push(["Description", f.description.slice(0, 140) + (f.description.length > 140 ? "…" : "")]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-4 shadow-sm">
        <Shield className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-base font-extrabold text-emerald-950">Ready to Publish?</h4>
          <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
            Please double-check your property details below. Your listing goes live as soon as you publish it.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 mb-4">Summary Overview</h4>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="border-b border-slate-100 pb-3">
              <dt className="text-xs font-semibold text-slate-400 capitalize">{label}</dt>
              <dd className="text-sm font-extrabold text-slate-900 capitalize mt-0.5">{value || "-"}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
