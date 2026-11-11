/**
 * Shared service-form state, validation and payload mapping.
 *
 * Kept out of the component file so the form body stays a pure component
 * module (React Fast Refresh only works when a file exports components alone).
 * Used by the public /post-service page and the super-admin listing modal, so
 * both send an identical shape to POST/PUT /services.
 */

// Mirrors the server rule (`businessName => required|max:150`) so an over-long
// name is caught on the field instead of after the poster hits Publish.
export const MAX_BUSINESS_NAME = 150;

export const emptyServiceForm = {
  category: "", subcategory: "",
  businessName: "", yearsExperience: "", contactPhone: "", contactEmail: "",
  districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "",
  address: "",
  description: "",
  images: [],
  features: [""],
  pricingPlans: [{ name: "", price: "" }],
};

/** Whitespace-only names are rejected server-side; catch them on the field. */
export function serviceNameError(businessName) {
  if (businessName && !businessName.trim()) return "Business name can't be only spaces";
  if (businessName.trim().length > MAX_BUSINESS_NAME) return `Must be ${MAX_BUSINESS_NAME} characters or fewer`;
  return null;
}

export function serviceProblems(f) {
  const e = [];
  if (!f.category) e.push("Select a service category");
  if (!f.businessName.trim()) e.push("Enter the business / service name");
  const nameErr = serviceNameError(f.businessName);
  if (nameErr) e.push(nameErr);
  if (!f.district) e.push("Select a district");
  if (!f.city) e.push("Select a city");
  if (!f.description.trim()) e.push("Add a service description");
  if (f.contactPhone && !/^[6-9]\d{9}$/.test(f.contactPhone)) e.push("Enter a valid 10-digit mobile number");
  return e;
}

export function buildServicePayload(f) {
  return {
    category: f.category,
    subcategory: f.subcategory || undefined,
    businessName: f.businessName.trim(),
    yearsExperience: f.yearsExperience ? Number(f.yearsExperience) : undefined,
    contactPhone: f.contactPhone || undefined,
    contactEmail: f.contactEmail || undefined,
    district: f.district, city: f.city, locality: f.locality || undefined,
    address: f.address.trim() || undefined,
    description: f.description.trim(),
    images: f.images,
    // Features is a flat list in this layout, mapped onto the API's key/value
    // feature rows. Trim before filtering so an entry typed as "  " is dropped
    // instead of saved as a blank row.
    features: f.features
      .map((v) => ({ key: "Feature", value: v.trim() }))
      .filter((ft) => ft.value),
    // Plans carry a name and a price only — validity and inclusions were
    // dropped from the form, and their (nullable) columns are left alone so
    // existing rows keep whatever they were saved with.
    pricingPlans: f.pricingPlans
      .map((p) => ({ ...p, name: (p.name || "").trim() }))
      .filter((p) => p.name && p.price)
      .map((p) => ({
        name: p.name,
        price: Number(p.price),
      })),
  };
}

/** Maps an existing listing (admin edit) back into form state. */
export function seedServiceForm(row) {
  if (!row) return emptyServiceForm;
  const feats = Array.isArray(row.features) ? row.features : [];
  // Services saved before the "What's Included" section was removed still have
  // `Includes` rows. Fold them into Features rather than filtering them out —
  // dropping them here would silently delete that content on the next save.
  const allFeatures = feats.map((x) => x.value).filter(Boolean);
  return {
    ...emptyServiceForm,
    category: row.category || "",
    subcategory: row.subcategory || "",
    businessName: row.businessName || "",
    yearsExperience: row.yearsExperience ?? "",
    contactPhone: row.contactPhone || "",
    contactEmail: row.contactEmail || "",
    district: row.district || "",
    city: row.city || "",
    locality: row.locality || "",
    address: row.address || "",
    description: row.description || "",
    images: Array.isArray(row.images) ? row.images : [],
    features: allFeatures.length ? allFeatures : [""],
    pricingPlans: Array.isArray(row.pricingPlans) && row.pricingPlans.length
      ? row.pricingPlans.map((p) => ({
          name: p.name || "",
          price: p.price ?? "",
        }))
      : emptyServiceForm.pricingPlans,
  };
}
