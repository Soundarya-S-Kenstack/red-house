/**
 * Loads Leaflet from the CDN once and resolves with `window.L`. Every caller
 * shares the same promise, so two maps on one page never add the script twice
 * (MapPinPicker loads it the same way; whichever runs first wins).
 */
const JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";

let pending = null;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (pending) return pending;
  pending = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${CSS}"]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = CSS;
      document.head.appendChild(link);
    }
    // Reuse a tag MapPinPicker may already have added.
    let script = document.querySelector(`script[src="${JS}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = JS;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve(window.L));
    script.addEventListener("error", () => { pending = null; reject(new Error("Leaflet failed to load")); });
  });
  return pending;
}
