/**
 * Shared product-form state, validation and payload mapping.
 *
 * Kept out of the component file so the form body stays a pure component
 * module (React Fast Refresh only works when a file exports components alone).
 * Used by the public /post-product page and the super-admin listing modal, so
 * both send an identical shape to POST/PUT /products.
 */

// Mirrors the server rule (`title => required|max:200`) so an over-long name
// is caught on the field instead of after the poster hits Publish.
export const MAX_TITLE = 200;

export const emptyProductForm = {
  category: "", subcategory: "",
  title: "", brand: "", description: "", condition: "New",
  images: [],
  features: [""],
  unit: "per piece",
  // Several products in one listing (e.g. a shop's range), each with its own
  // name and price — the product counterpart of a service's pricing plans.
  items: [{ name: "", price: "" }],
};

export const MAX_ITEM_NAME = 150;

/** The price the listing is saved with: its cheapest priced item, or 0. */
export function effectivePrice(f) {
  const prices = (f.items || []).map((it) => Number(it.price)).filter((n) => n > 0);
  return prices.length ? Math.min(...prices) : 0;
}

/**
 * Items to save. The first one may leave its name empty and take the listing's
 * title; when it is also the only one, the listing's own name and price
 * already say everything, so no item is stored.
 */
function itemsToSave(f) {
  const rows = (f.items || [])
    .map((it) => ({ name: (it.name || "").trim(), price: Number(it.price) || 0 }))
    .filter((it) => it.name || it.price > 0);
  if (rows.length === 1 && !rows[0].name) return [];
  return rows.map((it) => ({ ...it, name: it.name || f.title.trim().slice(0, MAX_ITEM_NAME) }));
}

/** Whitespace-only titles are rejected server-side; catch them on the field. */
export function productTitleError(title) {
  if (title && !title.trim()) return "Product name can't be only spaces";
  if (title.trim().length > MAX_TITLE) return `Must be ${MAX_TITLE} characters or fewer`;
  return null;
}

export function productProblems(f) {
  const e = [];
  if (!f.category) e.push("Select a product category");
  if (!f.title.trim()) e.push("Enter the product name");
  const titleErr = productTitleError(f.title);
  if (titleErr) e.push(titleErr);
  if (!(effectivePrice(f) > 0)) e.push("Enter the product price");
  if ((f.items || []).slice(1).some((it) => !(it.name || "").trim() && Number(it.price) > 0)) {
    e.push("Enter a name for each product you priced");
  }
  return e;
}

export function buildProductPayload(f) {
  return {
    category: f.category,
    subcategory: f.subcategory || undefined,
    title: f.title.trim(),
    brand: f.brand.trim() || undefined,
    description: f.description.trim() || undefined,
    condition: f.condition,
    images: f.images,
    // Trim before filtering, so a spec typed as "  " is dropped rather than
    // saved as a blank row on the public listing.
    features: f.features
      .map((v) => ({ key: "Spec", value: v.trim() }))
      .filter((ft) => ft.value),
    price: effectivePrice(f),
    // The form has no discount field; an older listing's is folded into the
    // price by seedProductForm.
    discountPrice: null,
    unit: f.unit,
    items: itemsToSave(f),
  };
}

/** Maps an existing listing (admin edit) back into form state. */
export function seedProductForm(row) {
  if (!row) return emptyProductForm;
  const feats = Array.isArray(row.features) ? row.features : [];
  const specs = feats.map((x) => x.value).filter(Boolean);
  return {
    ...emptyProductForm,
    category: row.category || "",
    subcategory: row.subcategory || "",
    title: row.title || "",
    brand: row.brand || "",
    description: row.description || "",
    condition: row.condition === "Used" ? "Used" : "New",
    images: Array.isArray(row.images) ? row.images : [],
    features: specs.length ? specs : [""],
    unit: row.unit || "per piece",
    items: Array.isArray(row.items) && row.items.length
      ? row.items.map((it) => ({ name: it.name || "", price: it.price ?? "" }))
      : [{ name: "", price: row.discountPrice ?? row.price ?? "" }],
  };
}
