import { useEffect, useRef, useState } from "react";
import { loadLeaflet } from "../../lib/leaflet";
import { cn } from "../../lib/cn";

/**
 * Read-only map with one pin, for a listing's saved coordinates.
 *
 * Replaces the keyless Google `maps?output=embed` iframe: on our pages Google
 * redirected it to its "lite" embed, which drew a ~128×117 map in the corner
 * of the frame on phones. Leaflet with the same tiles as MapPinPicker sizes to
 * its box everywhere. On touch screens one-finger dragging is off so a swipe
 * still scrolls the page; the +/- buttons and pinch zoom work.
 */
export default function ListingMap({ lat, lng, className }) {
  const box = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let map;
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !box.current) return;
        const touch = L.Browser.mobile || L.Browser.touch;
        map = L.map(box.current, {
          scrollWheelZoom: false,
          dragging: !touch,
          tap: false,
        }).setView([lat, lng], 16);

        const streets = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        });
        const satellite = L.layerGroup([
          L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
            maxZoom: 19,
            attribution: "Imagery &copy; Esri",
          }),
          L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}", {
            maxZoom: 19,
            pane: "overlayPane",
          }),
        ]);
        streets.addTo(map);
        L.control.layers({ Map: streets, Satellite: satellite }, null, { position: "topright" }).addTo(map);
        L.marker([lat, lng], { keyboard: false }).addTo(map);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lng]);

  if (failed) return null;
  return (
    <div
      ref={box}
      role="img"
      aria-label="Map showing the listing's location"
      // Leaflet panes use z-index up to 1000; isolate keeps them under the
      // sticky header and the mobile contact bar.
      className={cn("isolate z-0 h-56 w-full bg-surface-muted sm:h-72", className)}
    />
  );
}
