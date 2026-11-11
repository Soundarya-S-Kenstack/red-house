import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MapPin, Navigation, Search, Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";

const PLACEHOLDER_WORDS = ["Address", "Locality", "Landmark"];

const letterVariants = {
  initial: { y: "60%", opacity: 0 },
  animate: { y: "0%", opacity: 1 },
  exit: { y: "-60%", opacity: 0 },
};

// Split-text cycling placeholder: "Search <word>" where <word> rotates
// through PLACEHOLDER_WORDS, each swap animating in/out letter by letter.
// Native <input placeholder> can't be animated, so this renders as an
// absolutely-positioned overlay and is hidden once the input has focus or text.
function AnimatedSearchPlaceholder({ hidden }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (hidden) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % PLACEHOLDER_WORDS.length), 2200);
    return () => clearInterval(id);
  }, [hidden]);

  if (hidden) return null;

  const word = PLACEHOLDER_WORDS[index];

  return (
    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center text-sm text-ink-muted overflow-hidden">
      <span>Search&nbsp;</span>
      <span className="relative inline-flex overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.span key={word} className="inline-flex">
            {word.split("").map((ch, i) => (
              <motion.span
                key={`${word}-${i}`}
                variants={letterVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={{ duration: 0.25, delay: i * 0.02, ease: "easeOut" }}
                className="inline-block"
              >
                {ch}
              </motion.span>
            ))}
          </motion.span>
        </AnimatePresence>
      </span>
      <span>…</span>
    </div>
  );
}

// Free-form address/locality search for the map, backed by OSM's public
// Nominatim geocoder — the same free stack the map tiles already use, so no
// API key or backend endpoint is needed. Biased towards Tamil Nadu/India via
// the query suffix rather than a hard viewbox, so results outside TN still
// come back (useful for landmarks near district borders).
async function geocode(query) {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "5",
    countrycodes: "in",
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];
  return res.json();
}

// Where the map sits until the browser reports the real position — Trichy,
// roughly central to Tamil Nadu. Only ever seen for the moment before
// geolocation resolves, or when it is denied/unavailable.
const FALLBACK_LAT = 10.7905;
const FALLBACK_LNG = 78.7047;

export default function MapPinPicker({
  lat,
  lng,
  onChange,
  label = "Map Pin Location",
  // `{ lat, lng }` of the district/city/locality currently selected in the
  // form. The pin follows it as the poster drills down, so the map is already
  // in the right town before they touch it.
  locationHint = null,
}) {
  const [currentLat, setCurrentLat] = useState(lat || FALLBACK_LAT);
  const [currentLng, setCurrentLng] = useState(lng || FALLBACK_LNG);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const debounceRef = useRef(null);
  const mapRef = useRef(null);
  const leafletMap = useRef(null);
  const markerRef = useRef(null);
  // True when the component mounted with no pin of its own, i.e. a brand-new
  // listing. An edit arrives with saved coordinates, and those must never be
  // overwritten by wherever the person editing happens to be sitting.
  const wantsCurrentLocation = useRef(!(lat && lng));
  // Set once the pin's position comes from a deliberate act — dragging it,
  // clicking the map, a geocoder result, or "Locate Me". From then on the
  // district/city/locality dropdowns stop moving it, since the poster has
  // given a more precise answer than a town centroid.
  const pinnedByUser = useRef(Boolean(lat && lng));

  useEffect(() => {
    if (lat && lng) {
      setCurrentLat(lat);
      setCurrentLng(lng);
    }
  }, [lat, lng]);

  useEffect(() => {
    // Dynamic Leaflet loading to avoid bundler issues
    if (!window.L) {
      const script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      document.head.appendChild(script);

      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);

      script.onload = () => initMap();
    } else {
      initMap();
    }

    return () => {
      if (leafletMap.current) {
        leafletMap.current.remove();
        leafletMap.current = null;
      }
    };
  }, []);

  const updatePos = (newLat, newLng) => {
    const roundedLat = Number(Number(newLat).toFixed(6));
    const roundedLng = Number(Number(newLng).toFixed(6));
    setCurrentLat(roundedLat);
    setCurrentLng(roundedLng);
    onChange?.({ lat: roundedLat, lng: roundedLng });
  };

  /** Move the map and marker together, when both exist. */
  const moveTo = (nextLat, nextLng, zoom) => {
    updatePos(nextLat, nextLng);
    if (leafletMap.current && markerRef.current) {
      leafletMap.current.setView([nextLat, nextLng], zoom);
      markerRef.current.setLatLng([nextLat, nextLng]);
    }
  };

  // `silent` is used by the on-mount attempt: a denied permission there is an
  // ordinary outcome (the map simply stays on its fallback centre), whereas a
  // denial after the user clicked "Locate Me" deserves to be reported.
  const handleUseCurrentLocation = (silent = false) => {
    if (!("geolocation" in navigator)) {
      if (!silent) setGeoError("This browser can't share your location.");
      return;
    }
    if (!silent) setLocating(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocating(false);
        setGeoError("");
        if (!silent) pinnedByUser.current = true;
        updatePos(latitude, longitude);
        if (leafletMap.current && markerRef.current) {
          leafletMap.current.setView([latitude, longitude], 16);
          markerRef.current.setLatLng([latitude, longitude]);
        }
      },
      (err) => {
        setLocating(false);
        if (silent) return;
        setGeoError(
          err?.code === err?.PERMISSION_DENIED
            ? "Location permission denied — drag the pin or search instead."
            : "Couldn't get your location — drag the pin or search instead."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const initMap = () => {
    if (!mapRef.current || leafletMap.current || !window.L) return;

    const L = window.L;
    const map = L.map(mapRef.current).setView([currentLat, currentLng], 16);
    leafletMap.current = map;

    // Satellite imagery (Esri World Imagery) with a road/label overlay on top,
    // which is what makes it read like Google's hybrid view — the bare
    // imagery layer has no street names, so a pin is hard to place from it
    // alone. Both are free and key-less, like the OSM tiles they replace.
    const satellite = L.layerGroup([
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 21,
          maxNativeZoom: 19,
          attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics",
        }
      ),
      // Roads, boundaries and place labels, drawn over the imagery.
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 21, maxNativeZoom: 19, pane: "overlayPane" }
      ),
    ]);

    // Plain street map, for when the imagery is too busy to aim at a plot.
    const streets = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 21,
      maxNativeZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });

    satellite.addTo(map);
    L.control.layers({ Satellite: satellite, Map: streets }, null, { position: "topright" }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);

    const marker = L.marker([currentLat, currentLng], { draggable: true }).addTo(map);
    markerRef.current = marker;

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      pinnedByUser.current = true;
      updatePos(pos.lat, pos.lng);
    });

    map.on("click", (e) => {
      marker.setLatLng(e.latlng);
      pinnedByUser.current = true;
      updatePos(e.latlng.lat, e.latlng.lng);
    });

    // Drop the pin on the poster's current location by default. Runs only for
    // a new listing (see `wantsCurrentLocation`) and only once the map exists,
    // so the callback always has a marker to move. Silent: the browser's own
    // permission prompt is the ask, and a refusal just leaves the fallback
    // centre in place.
    if (wantsCurrentLocation.current) {
      wantsCurrentLocation.current = false;
      handleUseCurrentLocation(true);
    }
  };


  const flyTo = (newLat, newLng) => moveTo(newLat, newLng, 16);

  // Follow the district/city/locality picked in the form. Skipped once the
  // poster has placed the pin themselves — dragging it to the exact plot and
  // then having a locality change yank it back to the town centre would throw
  // away the more precise answer. Zoom tightens as the selection narrows.
  // The setState inside moveTo is what syncs the pin to the newly selected
  // place — this effect drives the Leaflet map (an external system) from a
  // prop, which is exactly what effects are for. It cannot loop: it runs only
  // when the *selected place* changes, and returns early when the pin is
  // already there.
  /* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
  useEffect(() => {
    if (!locationHint || pinnedByUser.current) return;
    const { lat: hintLat, lng: hintLng, precision } = locationHint;
    if (hintLat == null || hintLng == null) return;
    if (Number(hintLat) === currentLat && Number(hintLng) === currentLng) return;
    moveTo(Number(hintLat), Number(hintLng), precision === "locality" ? 15 : precision === "city" ? 13 : 10);
  }, [locationHint?.lat, locationHint?.lng, locationHint?.precision]);
  /* eslint-enable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const rows = await geocode(q);
        setResults(Array.isArray(rows) ? rows : []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  const pickResult = (r) => {
    pinnedByUser.current = true;
    flyTo(Number(r.lat), Number(r.lon));
    setQuery(r.display_name);
    setOpen(false);
  };

  const handleSearchSubmit = async () => {
    const q = query.trim();
    if (!q) return;
    clearTimeout(debounceRef.current);
    setSearching(true);
    try {
      const rows = await geocode(q);
      if (rows?.[0]) pickResult(rows[0]);
      else setResults([]);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-brand" /> {label}
        </label>
        <button
          type="button"
          // Called through an arrow so the click event isn't passed as
          // `silent` — a MouseEvent is truthy and would swallow the error.
          onClick={() => handleUseCurrentLocation(false)}
          disabled={locating}
          className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1 disabled:opacity-60 disabled:no-underline"
        >
          {locating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Navigation className="w-3 h-3" />}
          {locating ? "Locating…" : "Locate Me"}
        </button>
      </div>

      {geoError && <p className="text-xs text-ink-muted">{geoError}</p>}

      <div className="relative">
        <div className="flex items-center gap-2 rounded-xl border border-line-strong bg-white px-3 py-2 transition hover:border-ink-muted focus-within:border-brand focus-within:ring-2 focus-within:ring-brand-light">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <div className="relative flex-1 min-w-0">
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleSearchSubmit())}
              className="w-full bg-transparent outline-none text-sm text-ink border-0 focus:ring-0 p-0"
            />
            <AnimatedSearchPlaceholder hidden={query.length > 0} />
          </div>
          {searching && <Loader2 className="w-4 h-4 text-ink-muted animate-spin shrink-0" />}
        </div>

        {open && query.trim() && (
          <div className="absolute top-full left-0 right-0 mt-1 z-20 max-h-56 overflow-y-auto rounded-xl border border-line bg-white shadow-pop">
            {results.length === 0 && !searching ? (
              <div className="px-4 py-3 text-sm text-ink-muted text-center">No matches found</div>
            ) : (
              results.map((r) => (
                <button
                  key={r.place_id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickResult(r)}
                  className={cn(
                    "flex w-full items-start gap-2 px-4 py-2.5 text-left text-sm transition",
                    "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                  )}
                >
                  <MapPin className="w-4 h-4 mt-0.5 text-ink-muted shrink-0" />
                  <span className="truncate">{r.display_name}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Taller than a plain street map needs to be — at satellite zoom the
          buildings and plot boundaries are the point, and they are unusable in
          a 208px strip. */}
      <div className="relative rounded-2xl overflow-hidden border border-line h-64 sm:h-80 bg-slate-100 shadow-inner">
        <div ref={mapRef} className="w-full h-full z-10" />
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs text-ink-muted">
        <div>
          <span className="font-semibold text-ink">Lat:</span> {currentLat || "—"}
        </div>
        <div>
          <span className="font-semibold text-ink">Lng:</span> {currentLng || "—"}
        </div>
      </div>
    </div>
  );
}
