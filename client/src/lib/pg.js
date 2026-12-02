// PG / Hostel option vocabularies. Values must match the PG_* constants in
// server/app/Services/PropertyService.php; labels carry English + Tamil.

export const PG_FOR = [
  { value: "girls", label: "Girls", ta: "பெண்கள்" },
  { value: "boys", label: "Boys", ta: "ஆண்கள்" },
];

export const PG_SUITED_FOR = [
  { value: "students", label: "Students", ta: "மாணவர்கள்" },
  { value: "professionals", label: "Professionals", ta: "பணிபுரிபவர்கள்" },
];

export const PG_MEALS = [
  { value: "breakfast", label: "Breakfast", ta: "காலை உணவு" },
  { value: "lunch", label: "Lunch", ta: "மதிய உணவு" },
  { value: "dinner", label: "Dinner", ta: "இரவு உணவு" },
];

export const PG_COMMON_AREAS = [
  { value: "living_room", label: "Living Room", ta: "வரவேற்பறை" },
  { value: "study_room", label: "Study Room", ta: "படிப்பறை" },
  { value: "library", label: "Library", ta: "நூலகம்" },
  { value: "kitchen", label: "Kitchen", ta: "சமையலறை" },
  { value: "dining_hall", label: "Dining Hall", ta: "உணவுக்கூடம்" },
];

export const PG_SHARING = [
  { value: "private", label: "Private Room", ta: "தனி அறை" },
  { value: "double", label: "Double Sharing", ta: "இருவர் பகிர்வு" },
  { value: "triple", label: "Triple Sharing", ta: "மூவர் பகிர்வு" },
  { value: "three_plus", label: "3+ Sharing", ta: "3+ பகிர்வு" },
];

/** Per-room ("individual") amenities offered with a sharing option. */
export const PG_ROOM_AMENITIES = [
  { value: "ac", label: "AC", ta: "ஏசி" },
  { value: "attached_bathroom", label: "Attached Bathroom", ta: "இணைந்த குளியலறை" },
  { value: "cot_mattress", label: "Cot & Mattress", ta: "கட்டில் & மெத்தை" },
  { value: "wardrobe", label: "Wardrobe", ta: "அலமாரி" },
  { value: "study_table", label: "Study Table", ta: "படிப்பு மேசை" },
  { value: "geyser", label: "Geyser", ta: "கீசர்" },
  { value: "wifi", label: "Wi-Fi", ta: "வைஃபை" },
  { value: "tv", label: "TV", ta: "டிவி" },
  { value: "balcony", label: "Balcony", ta: "பால்கனி" },
  { value: "laundry", label: "Laundry", ta: "சலவை" },
  { value: "housekeeping", label: "Housekeeping", ta: "சுத்தம் செய்தல்" },
];

const index = (list) => Object.fromEntries(list.map((o) => [o.value, o]));
const ALL = {
  pgFor: index(PG_FOR),
  suitedFor: index(PG_SUITED_FOR),
  meals: index(PG_MEALS),
  commonAreas: index(PG_COMMON_AREAS),
  sharing: index(PG_SHARING),
  roomAmenities: index(PG_ROOM_AMENITIES),
};

/** Label for an option value, e.g. pgLabel("sharing", "double") → "Double Sharing". */
export function pgLabel(kind, value) {
  return ALL[kind]?.[value]?.label || String(value || "").replace(/_/g, " ");
}

/** Tamil label for an option value ("" when none). */
export function pgTa(kind, value) {
  return ALL[kind]?.[value]?.ta || "";
}

/** "Girls & Boys" / "Girls" — for cards and headings. */
export function pgForText(pg) {
  return (pg?.pgFor || []).map((v) => pgLabel("pgFor", v)).join(" & ");
}
