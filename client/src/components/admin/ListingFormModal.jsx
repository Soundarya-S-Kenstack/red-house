import { useEffect, useState } from "react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import Dropdown from "../common/Dropdown";
import PropertyFormWizard from "./PropertyFormWizard";
import WantedFormWizard from "./WantedFormWizard";
import ProjectFormWizard from "./ProjectFormWizard";
import ProjectTypeFlow from "../postproperty/ProjectTypeFlow";
import ProductServiceForm from "./ProductServiceForm";
import IntentChooser from "../postproperty/IntentChooser";
import { adminApi } from "../../lib/adminApi";
import { api } from "../../lib/api";
import { bilingualLabel, FURNISHING_OPTIONS } from "../../lib/bilingual";
import { useUiStore } from "../../store/useUiStore";

/**
 * Reusable listing editor. Each kind delegates to the same form the public
 * site uses, so admins see an identical field set: property → PropertyForm/
 * WantedFormWizard, project → ProjectFormWizard, product/service →
 * ProductServiceForm. Only property still falls through to the generic
 * sectioned renderer below (PROPERTY_SECTIONS), which handles create + edit
 * via `adminApi.createListing / updateListing`.
 *
 * Field types supported:
 *   text | textarea | number | select | multiselect | toggle | date | hidden
 * A `select`/`multiselect` field with `optionsKey` triggers async load from
 * `optionsLoader` (map key → async function). Cascading selects use `depends`
 * to re-fetch when a parent value changes.
 */

export default function ListingFormModal({
  open, onClose, kind, existing = null, onSaved,
}) {
  const toast = useUiStore((s) => s.showToast);
  const sections = SECTIONS_FOR_KIND[kind] || [];
  const [values, setValues] = useState({});
  const [lookups, setLookups] = useState({}); // { key: [{value,label}] }
  const [saving, setSaving] = useState(false);
  // Chosen listing type for a new property (buy / rent / wanted). Keyed by
  // `open` so reopening the modal re-asks, without a reset effect.
  const [intentState, setIntent] = useState({ open: false, value: null });
  const intent = intentState.open === open ? intentState.value : null;

  // Reset form each time modal opens with a different subject.
  useEffect(() => {
    if (!open) return;
    setValues(existing ? seedFromExisting(kind, existing) : DEFAULTS_FOR_KIND[kind] || {});
  }, [open, existing, kind]);

  // Collect option keys that need loading; run their loaders and store options.
  useEffect(() => {
    if (!open) return;
    const keys = new Set();
    sections.forEach((s) => s.fields.forEach((f) => {
      if (f.optionsKey && (!f.depends || values[f.depends])) keys.add(f.optionsKey);
    }));
    keys.forEach(async (k) => {
      const loader = OPTIONS_LOADERS[k];
      if (!loader) return;
      const dep = LOADER_DEPS[k] ? values[LOADER_DEPS[k]] : null;
      // Skip if dependency required but missing
      if (LOADER_DEPS[k] && !dep) return;
      try {
        const opts = await loader(dep);
        setLookups((prev) => ({ ...prev, [`${k}${dep ? `:${dep}` : ""}`]: opts }));
      } catch { /* ignore lookup fetch errors */ }
    });
  }, [open, values.district, values.city, sections]);

  const optionsFor = (f) => {
    const key = `${f.optionsKey}${f.depends ? `:${values[f.depends] || ""}` : ""}`;
    if (f.options) return f.options;
    return lookups[key] || [];
  };

  const setField = (name, v) => setValues((prev) => ({ ...prev, [name]: v }));

  const submit = async () => {
    setSaving(true);
    try {
      const payload = buildPayload(kind, values);
      if (existing) {
        await adminApi.updateListing(kind, existing.id, payload);
        toast(`${labelFor(kind)} updated`, "success");
      } else {
        await adminApi.createListing(kind, payload);
        toast(`${labelFor(kind)} created`, "success");
      }
      onSaved?.();
      onClose?.();
    } catch (e) {
      toast(e.message || "Save failed", "danger");
    } finally {
      setSaving(false);
    }
  };

  const title = `${existing ? "Edit" : "New"} ${labelFor(kind)}`;

  // Projects use the same wizard as the public /post-project page so the
  // required field set (#14) stays identical across admin, channel partner
  // and public flows.
  // A new project starts with the Layout / Apartment choice; editing keeps
  // the admin editor.
  if (kind === "project" && !existing) {
    const done = () => { onSaved?.(); onClose?.(); };
    return (
      <Modal open={open} onClose={onClose} title={title} size="xl">
        <ProjectTypeFlow
          onDone={done}
          onBack={onClose}
          renderLayout={() => <ProjectFormWizard lockedType="Layout" onCancel={onClose} onDone={done} />}
        />
      </Modal>
    );
  }
  if (kind === "project") {
    return (
      <Modal open={open} onClose={onClose} title={title} size="xl">
        <ProjectFormWizard
          existing={existing}
          onCancel={onClose}
          onDone={() => { onSaved?.(); onClose?.(); }}
        />
      </Modal>
    );
  }

  // Products and services use the same compact form as the public
  // /post-product and /post-service pages, so every surface shows an identical
  // field set. The generic sectioned form below could only reach a subset of
  // columns — it had no images, features, or pricing-plan editors at all, and
  // its snake_case field names did not match what the update endpoint accepts.
  if (kind === "product" || kind === "service") {
    return (
      <Modal open={open} onClose={onClose} title={title} size="xl">
        <ProductServiceForm
          kind={kind}
          existing={existing}
          onCancel={onClose}
          onDone={() => { onSaved?.(); onClose?.(); }}
        />
      </Modal>
    );
  }

  // Property uses the same 4-step wizard as the public /post-property page so
  // admins and channel partners fill in an identical set of fields. The other
  // kinds keep the generic sectioned form below.
  if (kind === "property") {
    // A new property first asks Buy / Rent-Lease / Wanted, mirroring the
    // intent chooser on /post-property. Editing skips it — the listing
    // already has an intent.
    const needsIntent = !existing && !intent;
    // "Wanted" is a genuinely different flow (2 steps, no area/photos/
    // amenities), so it gets its own wizard just like the public page does.
    const existingType = existing?.listingType || existing?.listing_type;
    const isWanted = existing ? existingType === "wanted" : intent === "wanted";
    const heading = isWanted ? `${existing ? "Edit" : "New"} Requirement (Wanted)` : title;
    return (
      <Modal
        open={open}
        onClose={onClose}
        title={needsIntent ? "New Property — choose listing type" : heading}
        size="xl"
      >
        {needsIntent ? (
          <IntentChooser onSelect={(v) => setIntent({ open, value: v })} />
        ) : isWanted ? (
          <WantedFormWizard
            existing={existing}
            onCancel={() => (existing ? onClose?.() : setIntent({ open, value: null }))}
            onDone={() => { onSaved?.(); onClose?.(); }}
          />
        ) : (
          <PropertyFormWizard
            existing={existing}
            intent={intent || "sell"}
            onCancel={() => (existing ? onClose?.() : setIntent({ open, value: null }))}
            onDone={() => { onSaved?.(); onClose?.(); }}
          />
        )}
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={submit} loading={saving}>{existing ? "Save changes" : "Create"}</Button>
        </div>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-6">
        {sections.map((section) => (
          <div key={section.title}>
            <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">{section.title}</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {section.fields.map((f) => (
                <Field
                  key={f.name}
                  field={f}
                  value={values[f.name]}
                  options={optionsFor(f)}
                  onChange={(v) => setField(f.name, v)}
                />
              ))}
            </div>
          </div>
        ))}
      </form>
    </Modal>
  );
}

function Field({ field, value, options, onChange }) {
  const common = "w-full rounded-lg border-line focus:border-admin focus:ring-admin text-sm";
  const wrap = field.full ? "sm:col-span-2" : "";

  if (field.type === "hidden") return null;

  if (field.type === "toggle") {
    return (
      <label className={`${wrap} flex items-center gap-2.5 text-sm font-medium text-ink cursor-pointer`}>
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked)}
          className="rounded border-line text-admin focus:ring-admin"
        />
        {field.label}
      </label>
    );
  }

  return (
    <div className={wrap}>
      <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
        {field.label}{field.required && <span className="text-danger ml-0.5">*</span>}
      </label>
      {field.type === "select" && (
        <Dropdown
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          tone="admin"
          required={field.required}
          aria-label={field.label}
          options={[
            { value: "", label: field.placeholder || "Select…" },
            ...options.map((o) => ({ value: o.value ?? o.id ?? o.name, label: o.label ?? o.name })),
          ]}
        />
      )}
      {field.type === "multiselect" && (
        // Tick-able chips instead of a native multi-select, which needed
        // Ctrl/Cmd-click and gave no clue that several could be picked.
        <div role="group" aria-label={field.label} className="flex flex-wrap gap-1.5 rounded-lg border border-line-strong/70 bg-white p-2">
          {options.map((o) => {
            const v = String(o.value ?? o.id ?? o.name);
            const list = Array.isArray(value) ? value.map(String) : [];
            const on = list.includes(v);
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? list.filter((x) => x !== v) : [...list, v])}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${on ? "border-admin bg-admin/10 text-admin" : "border-line text-ink-secondary hover:border-admin/50"}`}
              >
                {o.label ?? o.name}
              </button>
            );
          })}
        </div>
      )}
      {field.type === "textarea" && (
        <textarea
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          rows={field.rows || 3}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          className={common}
          required={field.required}
        />
      )}
      {(field.type === "text" || field.type === "number" || field.type === "date") && (
        <input
          type={field.type}
          value={value ?? ""}
          onChange={(e) => onChange(field.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)}
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          step={field.step}
          className={common}
          required={field.required}
        />
      )}
    </div>
  );
}

// ---- Options loaders (async) -------------------------------------------------
const OPTIONS_LOADERS = {
  districts:         () => adminApi.districts().then((r) => (r?.data ?? r).map((d) => ({ value: d.name, label: bilingualLabel(d), id: d.id }))),
  citiesByDistrict:  async (districtName) => {
    if (!districtName) return [];
    const dists = await adminApi.districts();
    const d = (dists?.data ?? dists).find((x) => x.name === districtName);
    if (!d) return [];
    const c = await adminApi.cities(d.id);
    return (c?.data ?? c).map((x) => ({ value: x.name, label: bilingualLabel(x), id: x.id }));
  },
  areasByCity:       async (cityName) => {
    // Fall back to empty; server needs city id, resolved server-side by name in
    // create/update flow, so an ad-hoc list here is best-effort only.
    if (!cityName) return [];
    return [];
  },
  propertyTypes:     () => adminApi.propertyTypes().then((r) => (r?.data ?? r).map((t) => ({ value: t.name, label: bilingualLabel(t) }))),
  projectTypes:      () => adminApi.projectTypes().then((r) => (r?.data ?? r).map((t) => ({ value: t.name, label: bilingualLabel(t), id: t.id }))),
  amenities:         () => adminApi.amenities().then((r) => (r?.data ?? r).map((a) => ({ value: String(a.id), label: bilingualLabel(a) }))),
  productCategories: () => adminApi.productCategories().then((r) => (r?.data ?? r).map((c) => ({ value: String(c.id), label: bilingualLabel(c) }))),
  areaUnits:         () => api.get("/master/area-units").then((r) => (Array.isArray(r) ? r : []).map((u) => ({ value: u.code, label: bilingualLabel(u) }))),
  serviceCategories: () => adminApi.serviceCategories().then((r) => (r?.data ?? r).map((c) => ({ value: String(c.id), label: bilingualLabel(c) }))),
};

const LOADER_DEPS = {
  citiesByDistrict: "district",
  areasByCity: "city",
};

// ---- Per-kind labels + defaults ---------------------------------------------
function labelFor(kind) {
  return { property: "Property", project: "Project", product: "Product", service: "Service" }[kind] || "Listing";
}

const DEFAULTS_FOR_KIND = {
  property: { listingType: "buy", category: "residential", status: "pending", featured: false, negotiable: false, verified: false },
  project:  { status: "pending", featured: false, verified: false },
  product:  { condition_type: "New", status: "pending", featured: false },
  service:  { status: "pending", featured: false },
};

function seedFromExisting(kind, row) {
  // Detail endpoint returns a normalized frontend shape from XxxService.mapRow.
  // For editing, keep whatever field names the update endpoint accepts. Since
  // update simply forwards `request->all()` into the service->update, sending
  // the same shape the service normally maps is safest.
  const clone = { ...row };
  return clone;
}

function buildPayload(kind, values) {
  // Prune empty strings; keep booleans + numbers.
  const out = {};
  Object.entries(values).forEach(([k, v]) => {
    if (v === "" || v === null || v === undefined) return;
    out[k] = v;
  });
  return out;
}

// ---- Field configs -----------------------------------------------------------
// Full introspection of every editable column per kind. Field names match the
// wire format the corresponding create/update service expects (mostly camelCase
// for property; snake_case for products/services/projects mirrors the DB).

const STATUS_PROPERTY = [
  { value: "draft",    label: "Draft" },
  { value: "pending",  label: "Pending" },
  { value: "active",   label: "Active" },
  { value: "rejected", label: "Rejected" },
  { value: "expired",  label: "Expired" },
  { value: "sold",     label: "Sold" },
];

const PROPERTY_SECTIONS = [
  {
    title: "Basics",
    fields: [
      { name: "title", label: "Title", type: "text", required: true, full: true, maxLength: 200 },
      { name: "listingType", label: "Listing type", type: "select", required: true, options: [
        { value: "buy", label: "For sale" },
        { value: "rent", label: "For rent" },
        { value: "wanted", label: "Wanted" },
        { value: "commercial", label: "Commercial" },
        { value: "plot", label: "Plot" },
      ]},
      { name: "category", label: "Category", type: "select", options: [
        { value: "residential", label: "Residential" },
        { value: "commercial", label: "Commercial" },
        { value: "plot", label: "Plot" },
      ]},
      { name: "type", label: "Property type", type: "select", optionsKey: "propertyTypes" },
      { name: "wantedFor", label: "Wanted for", type: "select", options: [
        { value: "", label: "—" },
        { value: "buy", label: "Buy" },
        { value: "rent_lease", label: "Rent / Lease" },
      ]},
      { name: "description", label: "Description", type: "textarea", full: true, rows: 4 },
    ],
  },
  {
    title: "Location",
    fields: [
      { name: "district", label: "District", type: "select", required: true, optionsKey: "districts" },
      { name: "city", label: "City", type: "select", required: true, optionsKey: "citiesByDistrict", depends: "district" },
      { name: "locality", label: "Locality / Area", type: "text" },
      { name: "address", label: "Address", type: "text", full: true, maxLength: 255 },
      { name: "lat", label: "Latitude", type: "number", step: "0.0000001" },
      { name: "lng", label: "Longitude", type: "number", step: "0.0000001" },
    ],
  },
  {
    title: "Pricing",
    fields: [
      { name: "price_min", label: "Price min (₹)", type: "number" },
      { name: "price_max", label: "Price max (₹)", type: "number" },
      { name: "price_per_sqft", label: "Price / sqft (₹)", type: "number" },
      { name: "negotiable", label: "Negotiable", type: "toggle" },
      { name: "monthly_rent", label: "Monthly rent (₹)", type: "number" },
      { name: "security_deposit", label: "Security deposit (₹)", type: "number" },
      { name: "lease_deposit", label: "Lease deposit (₹)", type: "number" },
      { name: "budget_min", label: "Budget min (₹) [wanted]", type: "number" },
      { name: "budget_max", label: "Budget max (₹) [wanted]", type: "number" },
    ],
  },
  {
    title: "Property Details",
    fields: [
      { name: "bedrooms", label: "Bedrooms", type: "number", min: 0 },
      { name: "bathrooms", label: "Bathrooms", type: "number", min: 0 },
      { name: "parking", label: "Parking spots", type: "number", min: 0 },
      { name: "area", label: "Area (built-up)", type: "number" },
      { name: "area_min", label: "Area min", type: "number" },
      { name: "area_max", label: "Area max", type: "number" },
      { name: "area_unit", label: "Area unit", type: "select", optionsKey: "areaUnits" },
      { name: "furnishing", label: "Furnishing", type: "select", options: FURNISHING_OPTIONS },
      { name: "facing", label: "Facing", type: "text" },
      { name: "floor", label: "Floor", type: "text" },
      { name: "age_years", label: "Age (years)", type: "number", min: 0 },
      { name: "possession_date", label: "Possession date", type: "date" },
      { name: "possession_status", label: "Possession status", type: "select", options: [
        { value: "Ready to Move", label: "Ready to Move" }, { value: "Under Construction", label: "Under Construction" },
      ]},
      { name: "rera_number", label: "RERA number", type: "text" },
      { name: "video_url", label: "Video URL", type: "text", full: true },
      { name: "amenities", label: "Amenities", type: "multiselect", optionsKey: "amenities", full: true },
    ],
  },
  {
    title: "Admin",
    fields: [
      { name: "status", label: "Status", type: "select", options: STATUS_PROPERTY },
      { name: "featured", label: "Featured", type: "toggle" },
      { name: "verified", label: "Verified", type: "toggle" },
      { name: "expires_at", label: "Expires at", type: "date" },
    ],
  },
];

// Projects no longer use a sectioned config — see ProjectFormWizard.

// Products and services now use ProductServiceForm (the same compact layout as
// the public pages), so only property still needs a sectioned config here.
const SECTIONS_FOR_KIND = {
  property: PROPERTY_SECTIONS,
};
