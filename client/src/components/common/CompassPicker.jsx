import { useEffect, useRef, useState } from "react";
import { Compass as CompassIcon, Navigation } from "lucide-react";
import { cn } from "../../lib/cn";

const DIRECTIONS = [
  { value: "North", short: "N", angle: 0 },
  { value: "North-East", short: "NE", angle: 45 },
  { value: "East", short: "E", angle: 90 },
  { value: "South-East", short: "SE", angle: 135 },
  { value: "South", short: "S", angle: 180 },
  { value: "South-West", short: "SW", angle: 225 },
  { value: "West", short: "W", angle: 270 },
  { value: "North-West", short: "NW", angle: 315 }
];

function hasOrientationSensor() {
  if (typeof window === "undefined") return false;
  if (typeof DeviceOrientationEvent === "undefined") return false;
  // Laptops/desktops expose the same API but have no magnetometer, so gate on
  // touch + coarse pointer as a proxy for "phone or tablet".
  return window.matchMedia?.("(pointer: coarse)").matches ?? navigator.maxTouchPoints > 0;
}

function nearestDirection(heading) {
  const norm = ((heading % 360) + 360) % 360;
  let best = DIRECTIONS[0];
  let bestDiff = 360;
  for (const d of DIRECTIONS) {
    const diff = Math.min(Math.abs(norm - d.angle), 360 - Math.abs(norm - d.angle));
    if (diff < bestDiff) { bestDiff = diff; best = d; }
  }
  return best;
}

export default function CompassPicker({ label = "Facing Direction", value, onChange }) {
  const active = DIRECTIONS.find((d) => d.value === value);
  const [live, setLive] = useState(false);
  const [heading, setHeading] = useState(null);
  const [sensorError, setSensorError] = useState("");
  const [sensorSupported] = useState(hasOrientationSensor);
  const handlerRef = useRef(null);
  const timeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (handlerRef.current) {
        window.removeEventListener("deviceorientationabsolute", handlerRef.current);
        window.removeEventListener("deviceorientation", handlerRef.current);
      }
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const onOrientation = (event) => {
    const heading = typeof event.webkitCompassHeading === "number"
      ? event.webkitCompassHeading
      : event.alpha != null ? 360 - event.alpha : null;
    if (heading != null) setHeading(heading);
  };

  const startLiveCompass = async () => {
    setSensorError("");
    if (typeof DeviceOrientationEvent === "undefined") {
      setSensorError("Device compass isn't supported on this browser.");
      return;
    }
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      try {
        const result = await DeviceOrientationEvent.requestPermission();
        if (result !== "granted") {
          setSensorError("Compass permission was denied.");
          return;
        }
      } catch {
        setSensorError("Couldn't get compass permission.");
        return;
      }
    }
    handlerRef.current = onOrientation;
    window.addEventListener("deviceorientationabsolute", onOrientation, true);
    window.addEventListener("deviceorientation", onOrientation, true);
    setLive(true);
    timeoutRef.current = setTimeout(() => {
      setHeading((h) => {
        if (h == null) setSensorError("No compass reading — this device may not have a sensor.");
        return h;
      });
    }, 4000);
  };

  const stopLiveCompass = () => {
    if (handlerRef.current) {
      window.removeEventListener("deviceorientationabsolute", handlerRef.current);
      window.removeEventListener("deviceorientation", handlerRef.current);
      handlerRef.current = null;
    }
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    setLive(false);
    setHeading(null);
  };

  const useLiveHeading = () => {
    if (heading == null) return;
    onChange(nearestDirection(heading).value);
    stopLiveCompass();
  };

  const dialAngle = live && heading != null ? heading : active ? active.angle : 0;

  return (
    <div className="w-full">
      {label && <label className="block text-sm font-medium text-ink mb-1">{label}</label>}
      <div className="flex flex-col gap-3 rounded-lg border border-line-strong bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="relative h-28 w-28 shrink-0 rounded-full border-2 border-line bg-surface-muted/40">
            <CompassIcon
              className={cn("absolute left-1/2 top-1/2 h-8 w-8 text-ink-muted/40", live ? "" : "transition-transform duration-300")}
              style={{ transform: `translate(-50%, -50%) rotate(${dialAngle}deg)` }}
            />
            {DIRECTIONS.map((d) => {
              const rad = (d.angle - 90) * (Math.PI / 180);
              const r = 48;
              const x = 50 + r * Math.cos(rad) * (56 / 100);
              const y = 50 + r * Math.sin(rad) * (56 / 100);
              const isActive = !live && value === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  title={d.value}
                  onClick={() => onChange(isActive ? "" : d.value)}
                  className={cn(
                    "absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[10px] font-bold transition",
                    isActive
                      ? "bg-brand text-white shadow-md scale-110"
                      : "bg-white text-ink-secondary border border-line-strong hover:border-brand hover:text-brand"
                  )}
                  style={{ left: `${x}%`, top: `${y}%` }}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-ink">
              {live ? (heading != null ? `${nearestDirection(heading).value} (${Math.round(heading)}°)` : "Reading…") : (value || "Not specified")}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              {live ? "Point your device the way the property faces." : sensorSupported ? "Tap a direction, or use your device's live compass." : "Tap a direction on the compass."}
            </p>
            {sensorError && <p className="mt-1 text-xs text-danger">{sensorError}</p>}
          </div>
        </div>

        <div className="sm:ml-auto flex shrink-0 gap-2">
          {!live ? (
            sensorSupported && (
              <button
                type="button"
                onClick={startLiveCompass}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-light px-3 py-2 text-xs font-bold text-brand hover:bg-brand-light/70"
              >
                <Navigation className="h-3.5 w-3.5" /> Use device compass
              </button>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={useLiveHeading}
                disabled={heading == null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                Set this direction
              </button>
              <button
                type="button"
                onClick={stopLiveCompass}
                className="rounded-lg border border-line px-3 py-2 text-xs font-bold text-ink-secondary hover:bg-surface-muted"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
