/**
 * Edit mode for the partner posting wizards.
 *
 * `seed*` turns a listing as GET /properties/:slug or /projects/:slug returns
 * it back into that wizard's form state, so Edit opens the same form the
 * listing was posted with, every field filled in. Location comes back by name
 * only; LocationSelects looks the district / city ids up from those names.
 *
 * `forEdit` prepares a create-style payload for PUT. Create payloads use
 * `value || undefined`, and JSON drops undefined keys — on an update that
 * would mean "leave unchanged", so a field the poster cleared would quietly
 * keep its old value. Clearable fields are sent as null (locality as "")
 * instead. Fields that must never be blanked (title, price, area...) are left
 * as they are.
 */

const CLEARABLE = [
  "subcategory", "address", "nearbyAreas", "mapLat", "mapLng", "facing",
  "description", "videoUrl", "plotLength", "plotWidth", "possessionStatus",
  "propertyAge", "securityDeposit", "maintenanceAmount", "budgetMin", "budgetMax",
  "builder", "possession", "totalLandArea", "launchDate", "aboutUs",
  "totalUnits", "availableUnits", "unitPrice", "priceUnit",
];

export function forEdit(payload) {
  const out = { ...payload };
  for (const k of CLEARABLE) if (out[k] === undefined) out[k] = null;
  if (out.locality === undefined) out.locality = "";
  // Plots are managed on the project page's plot map, never by a project edit.
  delete out.plots;
  // The listing type is fixed once posted.
  delete out.listingType;
  return out;
}

const str = (v) => (v === null || v === undefined ? "" : String(v));
const codes = (list) => (list || []).map((a) => (typeof a === "string" ? a : a?.code)).filter(Boolean);
const urls = (list) => (list || []).map((i) => (typeof i === "string" ? i : i?.url)).filter(Boolean);
const arr = (v) => (Array.isArray(v) ? v : str(v).split(",").map((s) => s.trim()).filter(Boolean));

/** Fields every wizard shares. */
function common(row) {
  return {
    title: row.title || "",
    districtId: "", district: row.district || "",
    cityId: "", city: row.city || "",
    areaId: "", locality: row.locality || "",
    address: row.address || "",
    mapLat: str(row.mapLat), mapLng: str(row.mapLng),
    locationCoords: null,
    nearbyAreas: arr(row.nearbyAreas),
    amenities: codes(row.amenities),
    images: urls(row.images),
    videoUrl: row.videoUrl || "",
    description: row.description || "",
  };
}

export function seedSellRent(row, emptyForm) {
  return {
    ...emptyForm,
    ...common(row),
    category: row.category || "residential",
    type: row.type || "", typeId: "",
    subcategory: row.subcategory || "",
    facing: row.facing || "",
    area: str(row.areaMin), areaUnit: row.areaUnit || "sqft",
    plotLength: str(row.plotLength), plotWidth: str(row.plotWidth),
    price: str(row.priceMin), priceUnit: row.priceUnit || "total", negotiable: !!row.negotiable,
    rentOrLease: row.rentOrLease || "rent",
    monthlyRent: str(row.monthlyRent), securityDeposit: str(row.securityDeposit), leaseDeposit: str(row.leaseDeposit),
    tenantType: row.tenantType || "any",
    maintenanceIncluded: row.maintenanceIncluded ?? true,
    maintenanceAmount: str(row.maintenanceAmount),
    furnishing: row.furnishing || "Semi-Furnished",
    possessionStatus: row.possessionStatus || "",
    propertyAge: row.propertyAge || "",
  };
}

export function seedWanted(row, emptyForm) {
  const preferred = Array.isArray(row.preferredLocations) && row.preferredLocations.length
    ? row.preferredLocations
    : (row.district ? [{ district: row.district, city: row.city, locality: row.locality }] : []);
  return {
    ...emptyForm,
    ...common(row),
    wantedFor: row.wantedFor || "buy",
    category: row.category || "residential",
    type: row.type || "", typeId: "",
    subcategory: row.subcategory || "",
    locations: preferred.map((l) => ({ districtId: "", district: l.district || "", cityId: "", city: l.city || "", locality: l.locality || "" })),
    facing: arr(row.facing),
    area: str(row.areaMin), areaUnit: row.areaUnit || "sqft",
    plotLength: str(row.plotLength), plotWidth: str(row.plotWidth),
    budgetMin: str(row.budgetMin), budgetMax: str(row.budgetMax),
    tenantType: row.tenantType || "any",
    maintenanceIncluded: row.maintenanceIncluded ?? true,
    maintenanceAmount: str(row.maintenanceAmount),
    furnishing: row.furnishing || "Semi-Furnished",
  };
}

export function seedPg(row, emptyForm, emptySharing) {
  const pg = row.pg || {};
  const sharing = (pg.sharing || []).map((s) => ({
    ...emptySharing(s.type),
    type: s.type, rent: str(s.rent), deposit: str(s.deposit), amenities: s.amenities || [],
  }));
  return {
    ...emptyForm,
    ...common(row),
    pgFor: pg.pgFor || [],
    suitedFor: pg.suitedFor || [],
    foodAvailable: pg.food ? !!pg.food.available : null,
    meals: pg.food?.meals || [],
    commonAreas: pg.commonAreas || [],
    totalBeds: str(pg.totalBeds),
    availableBeds: str(pg.availableBeds),
    sharing: sharing.length ? sharing : emptyForm.sharing,
  };
}

export function seedJv(row, emptyForm) {
  const jv = row.jv || {};
  const wa = jv.whatsappPhone || row.whatsappPhone || "";
  return {
    ...emptyForm,
    ...common(row),
    landmark: jv.landmark || "",
    projectTypes: jv.projectTypes || [],
    landType: jv.landType || "",
    landArea: str(jv.landArea),
    landAreaUnit: jv.landAreaUnit || "acres",
    terms: jv.terms || [],
    ownerBuiltupShare: str(jv.ownerBuiltupShare),
    ownerProfitShare: str(jv.ownerProfitShare),
    roadWidth: str(jv.roadWidth),
    roadWidthUnit: jv.roadWidthUnit || "ft",
    // A separate WhatsApp number only when it differs from the call number.
    whatsappSame: !wa || wa === (jv.contactPhone || row.contactPhone || row.ownerPhone),
    whatsappPhone: wa,
  };
}

export function seedLayout(row, emptyForm) {
  return {
    ...emptyForm,
    ...common(row),
    type: row.type || "Layout",
    builder: row.builder || "",
    possessionStatus: row.possessionStatus || "",
    launchDate: row.launchDate ? String(row.launchDate).slice(0, 10) : "",
    aboutUs: row.aboutUs || "",
    totalUnits: str(row.totalUnits), availableUnits: str(row.availableUnits),
    unitPrice: str(row.unitPrice), priceUnit: row.priceUnit || "per_cent",
    loanAvailable: !!row.loanAvailable,
    plots: [],
  };
}

let unitSeq = 0;
export function seedApartment(row, emptyForm) {
  const towers = (row.towers || []).map((t) => ({
    name: t.name || "",
    totalFloors: str(t.totalFloors),
    units: (t.units || []).map((u) => ({
      // Local key the variant editor addresses units by; not sent to the server.
      key: `e${++unitSeq}`,
      type: u.type,
      available: str(u.available), sold: str(u.sold),
      carpetArea: str(u.carpetArea), builtUpArea: str(u.builtUpArea),
      price: str(u.price), negotiable: !!u.negotiable,
      furniture: u.furniture || [],
      amenities: u.amenities || [],
      loanAssistance: !!u.loanAssistance,
      possessionStatus: u.possessionStatus || "",
      availableFrom: u.availableFrom ? String(u.availableFrom).slice(0, 10) : "",
    })),
  }));
  return {
    ...emptyForm,
    ...common(row),
    builder: row.builder || "",
    possessionStatus: row.possessionStatus || "",
    possession: row.possession ? String(row.possession).slice(0, 10) : "",
    totalLandArea: str(row.totalLandArea),
    towers: towers.length ? towers : emptyForm.towers,
  };
}
