import { useEffect, useState } from "react";
import SearchableSelect from "../common/SearchableSelect";
import { api } from "../../lib/api";
import { englishOf, tamilOf } from "../../lib/bilingual";

/**
 * Cascading District -> City -> Area picker backed by the Master Location
 * API (per the requirements doc: "the application must not store location
 * values manually inside forms"). Each dropdown stays disabled until its
 * parent value is selected.
 *
 * value: { districtId, district, cityId, city, areaId, locality }
 * onChange(patch) merges into the parent form's state.
 * showArea=false drops the third dropdown for forms that only need a city.
 * bilingual adds the Tamil name to each dropdown's label.
 */
export default function LocationSelects({ value, onChange, areaLabel = "Locality / Area", areaRequired = false, showArea = true, bilingual = false }) {
  const [districts, setDistricts] = useState([]);
  const [cities, setCities] = useState([]);
  const [areas, setAreas] = useState([]);

  useEffect(() => { api.get("/master/districts").then(setDistricts).catch(() => {}); }, []);

  // Editing a saved listing: the API gives district / city by name only, so
  // look the ids up once their lists load — without them the City and
  // Locality dropdowns would open disabled.
  const norm = (x) => String(x || "").trim().toLowerCase();
  useEffect(() => {
    if (value.districtId || !value.district || !districts.length) return;
    const d = districts.find((r) => norm(r.name) === norm(value.district));
    if (d) onChange({ districtId: String(d.id) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [districts, value.district, value.districtId]);
  useEffect(() => {
    if (value.cityId || !value.city || !cities.length) return;
    const c = cities.find((r) => norm(r.name) === norm(value.city));
    if (c) onChange({ cityId: String(c.id) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cities, value.city, value.cityId]);

  // Fetching-on-parent-change lives in effects; clearing the *previous*
  // parent's stale options lives in the event handlers below (an effect
  // shouldn't setState synchronously outside its async callback).
  useEffect(() => {
    if (!value.districtId) return;
    api.get(`/master/cities/${value.districtId}`).then(setCities).catch(() => setCities([]));
  }, [value.districtId]);

  useEffect(() => {
    if (!showArea || !value.cityId) return;
    setAreas([]);
    // New location module: reads cached localities from MySQL, and on a cold
    // city triggers an Overpass fetch server-side before returning. Falls back
    // to the legacy /master/areas endpoint so cities without coordinates
    // (older seed) still show whatever areas exist locally.
    api.get(`/localities/${value.cityId}`, { limit: 500 })
      .then((data) => setAreas(Array.isArray(data) ? data : []))
      .catch(() => {
        api.get(`/master/areas/${value.cityId}`)
          .then(setAreas)
          .catch(() => setAreas([]));
      });
  }, [showArea, value.cityId]);

  // Districts, cities and areas all carry latitude/longitude in the master
  // tables, so each selection also reports the coordinates of what was picked.
  // The map pin follows them (see `locationHint` in MapPinPicker), which saves
  // the poster dragging the marker across the state on every new listing.
  const coordsOf = (row, precision) =>
    row?.latitude != null && row?.longitude != null
      ? { lat: Number(row.latitude), lng: Number(row.longitude), precision }
      : null;

  const onDistrictChange = (e) => {
    const districtId = e.target.value;
    const district = districts.find((d) => String(d.id) === districtId);
    setCities([]);
    setAreas([]);
    onChange({
      districtId, district: district?.name || "",
      cityId: "", city: "", areaId: "", locality: "",
      locationCoords: coordsOf(district, "district"),
    });
  };

  const onCityChange = (e) => {
    const cityId = e.target.value;
    const city = cities.find((c) => String(c.id) === cityId);
    setAreas([]);
    onChange({
      cityId, city: city?.name || "", areaId: "", locality: "",
      locationCoords: coordsOf(city, "city"),
    });
  };

  // Areas come from two sources: /master/areas returns rows with ids, but
  // /localities returns Nominatim rows with only {name}. Keying by name works
  // for both — otherwise nominatim rows all share value="undefined" and only
  // the first click ever registers.
  const onAreaChange = (e) => {
    const name = e.target.value;
    const area = areas.find((a) => a.name === name);
    // A cold city served live by Nominatim returns names with no coordinates;
    // passing null there leaves the pin on the city, which is still right.
    onChange({ areaId: area?.id || "", locality: name, locationCoords: coordsOf(area, "locality") });
  };

  return (
    <div className="space-y-4">
      <SearchableSelect
        label={bilingual ? "District · மாவட்டம்" : "District"}
        value={value.districtId || ""}
        onChange={onDistrictChange}
        options={[{ value: "", label: "Select district" }, ...districts.map((d) => ({ value: String(d.id), label: englishOf(d), ta: tamilOf(d) }))]}
        placeholder="Search district…"
      />
      <SearchableSelect
        label={bilingual ? "City · சிட்டி" : "City / Town"}
        value={value.cityId || ""}
        onChange={onCityChange}
        disabled={!value.districtId}
        options={[{ value: "", label: value.districtId ? "Select city" : "Select district first" }, ...cities.map((c) => ({ value: String(c.id), label: englishOf(c), ta: tamilOf(c) }))]}
        placeholder="Search city…"
      />
      {showArea && <SearchableSelect
        label={`${bilingual ? "Area · ஏரியா" : areaLabel}${areaRequired ? "" : " (optional)"}`}
        value={value.locality || ""}
        onChange={onAreaChange}
        disabled={!value.cityId}
        options={[
          { value: "", label: value.cityId ? "Select locality" : "Select city first" },
          ...areas.map((a) => ({ value: a.name, label: englishOf(a), ta: tamilOf(a) })),
          // A saved locality that the city's list no longer returns still shows.
          ...(value.locality && !areas.some((a) => a.name === value.locality) ? [{ value: value.locality, label: value.locality }] : []),
        ]}
        placeholder="Search locality…"
      />}
    </div>
  );
}
