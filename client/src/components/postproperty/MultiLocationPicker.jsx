import { useEffect, useState } from "react";
import { MapPin, Plus, X } from "lucide-react";
import SearchableSelect from "../common/SearchableSelect";
import { api } from "../../lib/api";
import { englishOf, tamilOf } from "../../lib/bilingual";
import { MAX_LOCATIONS, emptyDraft, formatLocation, sameLocation } from "../../lib/wantedLocations";

/**
 * Several preferred locations for a Wanted post, each a District -> City ->
 * optional Locality, across any cities and districts.
 *
 * The three dropdowns compose one location (the `draft`); "Add location"
 * moves it into the chip list and resets city and locality so another city of
 * the same district is one pick away. The first chip is the primary location. The
 * draft lives in the parent form so the wizard can fold in a location the
 * buyer picked but never added (see `withDraft`).
 *
 * Localities come from two sources: /master/areas rows have ids, while
 * /localities rows (Nominatim-backed) only have names, so they are keyed by
 * name — the same compromise LocationSelects makes.
 */
export default function MultiLocationPicker({
  locations = [],
  draft = emptyDraft,
  onLocationsChange,
  onDraftChange,
  label = "Preferred Locations",
}) {
  const [districts, setDistricts] = useState([]);
  const [cities, setCities] = useState([]);
  const [areas, setAreas] = useState([]);

  useEffect(() => { api.get("/master/districts").then(setDistricts).catch(() => {}); }, []);

  useEffect(() => {
    if (!draft.districtId) return;
    api.get(`/master/cities/${draft.districtId}`).then(setCities).catch(() => setCities([]));
  }, [draft.districtId]);

  useEffect(() => {
    if (!draft.cityId) return;
    api.get(`/localities/${draft.cityId}`, { limit: 500 })
      .then((data) => setAreas(Array.isArray(data) ? data : []))
      .catch(() => {
        api.get(`/master/areas/${draft.cityId}`).then(setAreas).catch(() => setAreas([]));
      });
  }, [draft.cityId]);

  const onDistrictChange = (e) => {
    const districtId = e.target.value;
    const district = districts.find((d) => String(d.id) === districtId);
    setCities([]);
    setAreas([]);
    onDraftChange({ ...emptyDraft, districtId, district: district?.name || "" });
  };

  const onCityChange = (e) => {
    const cityId = e.target.value;
    const city = cities.find((c) => String(c.id) === cityId);
    setAreas([]);
    onDraftChange({ ...draft, cityId, city: city?.name || "", locality: "" });
  };

  const onAreaChange = (e) => onDraftChange({ ...draft, locality: e.target.value });

  const atMax = locations.length >= MAX_LOCATIONS;
  const candidate = { district: draft.district, city: draft.city, locality: draft.locality };
  const duplicate = draft.city && locations.some((l) => sameLocation(l, candidate));
  const canAdd = Boolean(draft.district && draft.city) && !duplicate && !atMax;

  const add = () => {
    if (!canAdd) return;
    onLocationsChange([...locations, candidate]);
    // Keep the district (its city list stays loaded) but clear the city:
    // leaving it selected flagged the entry just added as "Already added."
    setAreas([]);
    onDraftChange({ ...draft, cityId: "", city: "", locality: "" });
  };

  const remove = (i) => onLocationsChange(locations.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-4">
      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
        {label} <span className="normal-case font-semibold text-slate-400">(add up to {MAX_LOCATIONS}, across any cities)</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SearchableSelect
          label="District"
          value={draft.districtId || ""}
          onChange={onDistrictChange}
          options={[{ value: "", label: "Select district" }, ...districts.map((d) => ({ value: String(d.id), label: englishOf(d), ta: tamilOf(d) }))]}
          placeholder="Search district…"
        />
        <SearchableSelect
          label="City / Town"
          value={draft.cityId || ""}
          onChange={onCityChange}
          disabled={!draft.districtId}
          options={[{ value: "", label: draft.districtId ? "Select city" : "Select district first" }, ...cities.map((c) => ({ value: String(c.id), label: englishOf(c), ta: tamilOf(c) }))]}
          placeholder="Search city…"
        />
        <SearchableSelect
          label="Locality (optional)"
          value={draft.locality || ""}
          onChange={onAreaChange}
          disabled={!draft.cityId}
          options={[{ value: "", label: draft.cityId ? "Any locality" : "Select city first" }, ...areas.map((a) => ({ value: a.name, label: englishOf(a), ta: tamilOf(a) }))]}
          placeholder="Search locality…"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={add}
          disabled={!canAdd}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Add location
        </button>
        {duplicate && <span className="text-xs text-slate-500">Already added.</span>}
        {atMax && <span className="text-xs text-slate-500">Maximum {MAX_LOCATIONS} locations added.</span>}
      </div>

      {locations.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {locations.map((l, i) => {
            const text = formatLocation(l);
            return (
              <span
                key={`${l.district}|${l.city}|${l.locality || ""}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700"
              >
                <MapPin className="h-3 w-3" />
                {l.locality ? text : `${text} (any locality)`}
                {/* The first location is saved as the listing's own
                    district / city / locality. */}
                {i === 0 && <span className="text-[10px] font-bold uppercase text-blue-500">primary</span>}
                <button type="button" onClick={() => remove(i)} aria-label={`Remove ${text}`} className="hover:text-blue-900">
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-slate-500">Pick a district and city, then press "Add location". Repeat for every area you'd consider.</p>
      )}
    </div>
  );
}
