import { useEffect, useState } from "react";
import { Select } from "../admin/ui";
import SearchableSelect from "../common/SearchableSelect";
import { usePropertyTypes } from "../../hooks/useMasterData";
import { usePropertySubTypes } from "../../hooks/usePropertySubTypes";
import { api } from "../../lib/api";
import { englishOf, entryLabel, tamilOf } from "../../lib/bilingual";

/**
 * The hero search bar's filter set, reused on the agent's own listings table:
 * Category -> Property Type -> Sub-Property, plus District -> City -> Locality.
 *
 * The category/type controls are plain `Select`s (matching the admin/agent
 * table chrome) so they sit naturally next to the existing search / kind /
 * status controls. The three location controls use `SearchableSelect`
 * instead — a district has up to 34 cities and a city up to 426 localities,
 * which is far past what is reasonable to scroll.
 *
 * `value` is a flat object of the active filter values; `onChange` receives a
 * patch. The parent owns the state so it can keep it in the URL query string.
 */
export default function ListingFilters({ value, onChange }) {
  const propertyTypes = usePropertyTypes();

  const categories = Object.keys(propertyTypes);
  const category = value.category || "";
  const typeList = category ? (propertyTypes[category] || []) : [];
  const subTypes = usePropertySubTypes(category, value.type);

  // District -> City -> Locality, from the same Master Location APIs the
  // public search uses, so admin-added locations appear here too.
  const [districts, setDistricts] = useState([]);
  const [cities, setCities] = useState([]);
  const [areas, setAreas] = useState([]);

  useEffect(() => { api.get("/master/districts").then((r) => setDistricts(Array.isArray(r) ? r : [])).catch(() => {}); }, []);

  const districtId = value.districtId || "";
  const cityId = value.cityId || "";

  useEffect(() => {
    if (!districtId) return;
    let alive = true;
    api.get(`/master/cities/${districtId}`)
      .then((r) => { if (alive) setCities(Array.isArray(r) ? r : []); })
      .catch(() => { if (alive) setCities([]); });
    return () => { alive = false; };
  }, [districtId]);

  useEffect(() => {
    if (!cityId) return;
    let alive = true;
    api.get(`/localities/${cityId}`, { limit: 500 })
      .then((r) => { if (alive) setAreas(Array.isArray(r) ? r : []); })
      .catch(() => { if (alive) setAreas([]); });
    return () => { alive = false; };
  }, [cityId]);

  // Each level clears the ones below it, so a stale city can't survive a
  // district change and silently filter everything out.
  const onCategory = (e) => onChange({ category: e.target.value, type: "", subType: "" });
  const onType = (e) => onChange({ type: e.target.value, subType: "" });
  const onSubType = (e) => onChange({ subType: e.target.value });

  const onDistrict = (e) => {
    const id = e.target.value;
    setCities([]); setAreas([]);
    onChange({
      districtId: id,
      district: districts.find((d) => String(d.id) === id)?.name || "",
      cityId: "", city: "", locality: "",
    });
  };
  const onCity = (e) => {
    const id = e.target.value;
    setAreas([]);
    onChange({
      cityId: id,
      city: cities.find((c) => String(c.id) === id)?.name || "",
      locality: "",
    });
  };
  const onLocality = (e) => onChange({ locality: e.target.value });

  const opts = (rows, placeholder, toOpt) => [{ value: "", label: placeholder }, ...rows.map(toOpt)];
  // These are native <select>s, whose <option> can only hold flat text, so
  // both languages go on one line ("Apartment அபார்ட்மெண்ட்"). Entries with
  // no translation render their English name alone.
  const nameOpt = (e) => ({ value: e.value, label: entryLabel(e) });
  const rowOpt = (r) => ({ value: String(r.id), label: englishOf(r), ta: tamilOf(r) });

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Select value={category} onChange={onCategory}
        options={opts(categories, "All categories", (c) => ({ value: c, label: c.charAt(0).toUpperCase() + c.slice(1) }))} />

      <Select value={value.type || ""} onChange={onType} disabled={!category}
        options={opts(typeList, category ? "All property types" : "Select a category first", nameOpt)} />

      <Select value={value.subType || ""} onChange={onSubType} disabled={!subTypes.length}
        options={opts(subTypes, subTypes.length ? "All sub-properties" : "No sub-properties", nameOpt)} />

      <SearchableSelect value={districtId} onChange={onDistrict} placeholder="Search district…"
        className="h-10 border-line font-medium"
        options={opts(districts, "All districts", rowOpt)} />

      <SearchableSelect value={cityId} onChange={onCity} disabled={!districtId} placeholder="Search city…"
        className="h-10 border-line font-medium"
        options={opts(cities, districtId ? "All cities" : "Select a district first", rowOpt)} />

      <SearchableSelect value={value.locality || ""} onChange={onLocality} disabled={!cityId} placeholder="Search locality…"
        className="h-10 border-line font-medium"
        options={opts(areas, cityId ? "All localities" : "Select a city first", (a) => ({ value: a.name, label: englishOf(a), ta: tamilOf(a) }))} />
    </div>
  );
}
