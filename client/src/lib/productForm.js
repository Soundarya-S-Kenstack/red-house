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
  price: "", discountPrice: "", unit: "per piece",
  // Several products in one listing (e.g. a shop's range), each with its own
  // name and price — the product counterpart of a service's pricing plans.
  items: [{ name: "", price: "" }],
};

export const MAX_ITEM_NAME = 150;

/** Items with a name; a price is optional and defaults to 0 on the server. */
export function filledItems(f) {
  return (f.items || [])
    .map((it) => ({ name: (it.name || "").trim(), price: it.price }))
    .filter((it) => it.name);
}

/** Lowest priced item, used as the listing price when none is typed. */
function lowestItemPrice(f) {
  const prices = filledItems(f).map((it) => Number(it.price)).filter((n) => n > 0);
  return prices.length ? Math.min(...prices) : 0;
}

/** The price the listing is saved with: the typed one, else the cheapest item. */
export function effectivePrice(f) {
  return Number(f.price) > 0 ? Number(f.price) : lowestItemPrice(f);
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
  if (!(effectivePrice(f) > 0)) e.push("Enter a price, or add a product with a price");
  if ((f.items || []).some((it) => !(it.name || "").trim() && Number(it.price) > 0)) {
    e.push("Enter a name for each product you priced");
  }
  if (f.discountPrice && Number(f.discountPrice) > effectivePrice(f)) {
    e.push("Discount price can't be higher than the price");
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
    discountPrice: f.discountPrice ? Number(f.discountPrice) : undefined,
    unit: f.unit,
    items: filledItems(f).map((it) => ({ name: it.name, price: Number(it.price) || 0 })),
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
    price: row.price ?? "",
    discountPrice: row.discountPrice ?? "",
    unit: row.unit || "per piece",
    items: Array.isArray(row.items) && row.items.length
      ? row.items.map((it) => ({ name: it.name || "", price: it.price ?? "" }))
      : emptyProductForm.items,
  };
}
