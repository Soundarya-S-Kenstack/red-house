import {
  Briefcase, FileText, Image as ImageIcon, IndianRupee, MapPin, Star, UserRound,
} from "lucide-react";
import Input from "../common/Input";
import CategoryPicker from "./CategoryPicker";
import LocationSelects from "./LocationSelects";
import ImageUploader from "./ImageUploader";
import { Section, Row, RepeatList, Field } from "./CompactFormLayout";
import { MAX_BUSINESS_NAME, serviceNameError } from "../../lib/serviceForm";

/**
 * The service form body — every field, grouped into compact cards. Shared by
 * the public /post-service page and the super-admin listing modal so both
 * show an identical field set and layout.
 */
export default function ServiceFormFields({ f, setF, showErr }) {
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const nameErr = serviceNameError(f.businessName);

  const setPlan = (i, patch) => setF((s) => ({ ...s, pricingPlans: s.pricingPlans.map((p, idx) => (idx === i ? { ...p, ...patch } : p)) }));
  const addPlan = () => setF((s) => ({ ...s, pricingPlans: [...s.pricingPlans, { name: "", price: "" }] }));
  const removePlan = (i) => setF((s) => ({ ...s, pricingPlans: s.pricingPlans.filter((_, idx) => idx !== i) }));

  return (
    <>
      <Section icon={Briefcase} title="Service Details" tint="blue">
        <CategoryPicker
          endpoint="/master/service-categories"
          value={f}
          onChange={(patch) => setF((s) => ({ ...s, ...patch }))}
        />
        <Input
          label="Business / Service Name *"
          value={f.businessName}
          onChange={(e) => set("businessName", e.target.value)}
          placeholder="e.g., ABC Services"
          maxLength={MAX_BUSINESS_NAME}
          error={showErr && !f.businessName.trim() ? "Business name is required" : nameErr || undefined}
        />
      </Section>

      <Section icon={UserRound} title="Contact Information" tint="blue">
        <Row>
          <Input
            label="Mobile"
            inputMode="numeric"
            value={f.contactPhone}
            onChange={(e) => set("contactPhone", e.target.value.replace(/\D/g, "").slice(0, 10))}
            placeholder="Enter mobile"
            error={showErr && f.contactPhone && !/^[6-9]\d{9}$/.test(f.contactPhone) ? "Invalid number" : undefined}
          />
          <Input
            label="Experience (Years)"
            type="number"
            value={f.yearsExperience}
            onChange={(e) => set("yearsExperience", e.target.value)}
            placeholder="e.g., 5"
          />
        </Row>
        <Input
          label="Email (optional)"
          type="email"
          value={f.contactEmail}
          onChange={(e) => set("contactEmail", e.target.value)}
          placeholder="you@example.com"
        />
      </Section>

      <Section icon={MapPin} title="Location Details" tint="red">
        <LocationSelects value={f} onChange={(patch) => setF((s) => ({ ...s, ...patch }))} />
        {/* No pincode field: the `services` table has no such column, so a
            pincode would be silently discarded on save. Address is stored. */}
        <Input
          label="Address"
          value={f.address}
          onChange={(e) => set("address", e.target.value)}
          placeholder="Enter complete address"
        />
      </Section>

      <Section icon={FileText} title="Service Description" tint="purple">
        <Field
          label="Description"
          required
          error={showErr && !f.description.trim() ? "Description is required" : undefined}
        >
          <textarea
            value={f.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Describe your service in detail..."
            className="w-full min-h-[110px] rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-muted outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/30"
          />
        </Field>
      </Section>

      <Section icon={ImageIcon} title="Service Images" tint="green">
        <ImageUploader
          images={f.images}
          onChange={(v) => set("images", v)}
          min={0}
          max={10}
          uploadPath="/uploads/service-image"
        />
      </Section>

      <Section icon={Star} title="Service Features" tint="amber">
        <RepeatList
          items={f.features}
          onChange={(v) => set("features", v)}
          placeholder="e.g., 24/7 support"
        />
      </Section>

      <Section icon={IndianRupee} title="Pricing Plans" tint="indigo">
        <div className="space-y-3">
          {f.pricingPlans.map((p, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-700">
                  <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 text-xs font-extrabold flex items-center justify-center">{i + 1}</span>
                  Pricing Plan {i + 1}
                </span>
                {f.pricingPlans.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePlan(i)}
                    aria-label={`Remove plan ${i + 1}`}
                    className="p-1.5 rounded-lg text-slate-400 transition hover:bg-white hover:text-danger"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                  </button>
                )}
              </div>
              <Row>
                <Input placeholder="Plan Name" value={p.name} onChange={(e) => setPlan(i, { name: e.target.value })} />
                <Input placeholder="Price" type="number" value={p.price} onChange={(e) => setPlan(i, { price: e.target.value })} />
              </Row>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={addPlan}
          className="w-full h-10 rounded-lg border border-emerald-500/60 bg-emerald-50 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100 inline-flex items-center justify-center gap-2"
        >
          <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v8M8 12h8" strokeLinecap="round" /></svg>
          Add Another Pricing Plan
        </button>
      </Section>
    </>
  );
}
