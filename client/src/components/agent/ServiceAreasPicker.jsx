import { useEffect, useState } from "react";
import { MapPin, Plus, X } from "lucide-react";
import SearchableSelect from "../common/SearchableSelect";
import { api } from "../../lib/api";
import { englishOf, tamilOf } from "../../lib/bilingual";
import { MAX_SERVICE_AREAS, formatServiceArea } from "../../lib/serviceAreas";

/**
 * The towns and districts a channel partner serves, across any districts.
 *
 * Pick a district, then each town to add it — a town is added the moment it's
 * picked, so there is no "Add" step to forget. "All of <district>" adds the
 * whole district instead, folding in any of its towns already added. The
 * first chip is the partner's primary area (their profile's district/town).
 *
 * The selected district lives in the parent, so a form can treat a district
 * picked with nothing added as "all of it" when submitting.
 *
 * areas: [{ districtId, district, cityId, city }] — cityId "" for a whole district.
 */
export default function ServiceAreasPicker({ areas, onChange, districtId, onDistrictChange, disabled = false }) {
  const [districts, setDistricts] = useState([]);
  const [cities, setCities] = useState([]);

  useEffect(() => {
    api.get("/master/districts").then(setDistricts).catch(() => setDistricts([]));
  }, []);

  useEffect(() => {
    if (!districtId) return;
    api.get(`/master/cities/${districtId}`).then(setCities).catch(() => setCities([]));
  }, [districtId]);

  const district = districts.find((d) => String(d.id) === String(districtId)) || null;
  const sameDistrict = (a) => String(a.districtId) === String(districtId);
  const wholeDistrictAdded = areas.some((a) => sameDistrict(a) && !a.cityId);
  const atMax = areas.length >= MAX_SERVICE_AREAS;

  const pickDistrict = (e) => {
    const id = e.target.value;
    setCities([]);
    onDistrictChange(id, districts.find((d) => String(d.id) === id) || null);
  };

  const pickCity = (e) => {
    const city = cities.find((c) => String(c.id) === e.target.value);
    if (!city || !district || atMax) return;
    if (areas.some((a) => String(a.cityId) === String(city.id))) return;
    onChange([...areas, { districtId: String(district.id), district: district.name, cityId: String(city.id), city: city.name }]);
  };

  // The whole district takes the place of its first town chip, so adding it
  // never changes which area is primary.
  const addWholeDistrict = () => {
    if (!district || wholeDistrictAdded) return;
    const whole = { districtId: String(district.id), district: district.name, cityId: "", city: "" };
    const at = areas.findIndex(sameDistrict);
    const rest = areas.filter((a) => !sameDistrict(a));
    if (at === -1 && atMax) return;
    onChange(at === -1 ? [...rest, whole] : [...rest.slice(0, at), whole, ...rest.slice(at)]);
  };

  const remove = (i) => onChange(areas.filter((_, idx) => idx !== i));

  const addedCityIds = new Set(areas.map((a) => String(a.cityId)));
  const cityOptions = [
    {
      value: "",
      label: !districtId
        ? "Select district first"
        : wholeDistrictAdded
          ? "Every town here is covered"
          : "Select a town to add",
    },
    ...cities
      .filter((c) => !addedCityIds.has(String(c.id)))
      .map((c) => ({ value: String(c.id), label: englishOf(c), ta: tamilOf(c) })),
  ];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <SearchableSelect
          label="District"
          value={districtId || ""}
          onChange={pickDistrict}
          disabled={disabled}
          placeholder="Search district…"
          options={[
            { value: "", label: "Select district" },
            ...districts.map((d) => ({ value: String(d.id), label: englishOf(d), ta: tamilOf(d) })),
          ]}
        />
        <SearchableSelect
          label="Add a town"
          value=""
          onChange={pickCity}
          disabled={disabled || !districtId || wholeDistrictAdded || atMax}
          placeholder="Search town…"
          options={cityOptions}
        />
      </div>

      {district && !wholeDistrictAdded && !disabled && (
        <button
          type="button"
          onClick={addWholeDistrict}
          disabled={atMax && !areas.some(sameDistrict)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-agent-dark hover:underline disabled:opacity-50 disabled:no-underline"
        >
          <Plus className="h-3.5 w-3.5" /> All of {englishOf(district)}
        </button>
      )}

      {areas.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {areas.map((a, i) => {
            const text = formatServiceArea(a);
            return (
              <span
                key={`${a.districtId}:${a.cityId || "*"}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-agent-light px-3 py-1.5 text-xs font-semibold text-agent-dark"
              >
                <MapPin className="h-3 w-3" />
                {text}
                {i === 0 && <span className="text-[10px] font-bold uppercase opacity-70">primary</span>}
                {!disabled && (
                  <button type="button" onClick={() => remove(i)} aria-label={`Remove ${text}`} className="hover:opacity-70">
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-ink-muted">
          Pick the towns you work in, or a whole district. Add as many as you need, across districts.
        </p>
      )}
      {atMax && <p className="text-xs text-ink-muted">Maximum {MAX_SERVICE_AREAS} service areas.</p>}
    </div>
  );
}
