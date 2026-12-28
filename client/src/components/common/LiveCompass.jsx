import { useCallback, useEffect, useRef, useState } from "react";
import { Navigation } from "lucide-react";

const DIRECTIONS = [
  ["North", "வடக்கு", "N"], ["North-East", "வடகிழக்கு", "NE"], ["East", "கிழக்கு", "E"], ["South-East", "தென்கிழக்கு", "SE"],
  ["South", "தெற்கு", "S"], ["South-West", "தென்மேற்கு", "SW"], ["West", "மேற்கு", "W"], ["North-West", "வடமேற்கு", "NW"],
];
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const DEGREES = Array.from({ length: 12 }, (_, i) => i * 30);

const needsPermission = () => typeof DeviceOrientationEvent !== "undefined"
  && typeof DeviceOrientationEvent.requestPermission === "function";

/** Degrees clockwise from north that the top of the screen points to, or null. */
function readHeading(e) {
  let deg;
  if (typeof e.webkitCompassHeading === "number") deg = e.webkitCompassHeading; // iOS
  else if (e.absolute && e.alpha != null) deg = 360 - e.alpha;
  else return null; // relative to wherever the phone started, not to north
  return (deg + (window.screen?.orientation?.angle || 0) + 360) % 360;
}

/**
 * Live compass: the dial turns so its N always points north, and the fixed
 * marker at the top shows the way the phone faces.
 */
export default function LiveCompass() {
  // `turn` keeps counting past 360 so the dial never spins back at north.
  const [turn, setTurn] = useState(null);
  const [started, setStarted] = useState(false);
  const [message, setMessage] = useState("");
  const stopRef = useRef(null);

  const listen = useCallback((allowed = false) => {
    stopRef.current?.();
    let got = false;
    const onMove = (e) => {
      const heading = readHeading(e);
      if (heading === null) return;
      if (!got) { got = true; setMessage(""); }
      setTurn((prev) => (prev === null ? heading : prev + ((((heading - prev) % 360) + 540) % 360) - 180));
    };
    const event = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(event, onMove);
    const timer = setTimeout(() => {
      if (!got && !(needsPermission() && !allowed)) setMessage("No compass sensor found. Open this page on a phone to see the live direction.");
    }, 3000);
    stopRef.current = () => { window.removeEventListener(event, onMove); clearTimeout(timer); };
  }, []);

  // Works straight away where the sensor is open to pages. iPhones send
  // nothing until the Start button is tapped.
  useEffect(() => {
    listen();
    return () => stopRef.current?.();
  }, [listen]);

  const start = async () => {
    try {
      if (await DeviceOrientationEvent.requestPermission() !== "granted") {
        setMessage("Compass permission was denied. Allow Motion & Orientation access and try again.");
        return;
      }
      setStarted(true);
      listen(true);
    } catch {
      setMessage("Couldn't get compass permission.");
    }
  };

  const heading = turn === null ? null : ((Math.round(turn) % 360) + 360) % 360;
  const [en, ta, short] = DIRECTIONS[Math.round((heading ?? 0) / 45) % 8];

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <div aria-live="off">
        <div className="text-4xl font-extrabold tabular-nums text-ink">{heading === null ? "--" : `${heading}° ${short}`}</div>
        <div className="mt-1 text-sm font-semibold text-ink-secondary">
          {heading === null ? "Waiting for the compass" : <>{en} · <span lang="ta">{ta}</span></>}
        </div>
      </div>

      <svg viewBox="0 0 320 320" className="w-full max-w-[340px]" role="img" aria-label={heading === null ? "Compass" : `Facing ${en}, ${heading} degrees`}>
        <circle cx="160" cy="160" r="156" fill="#0f172a" />
        <circle cx="160" cy="160" r="148" fill="#ffffff" />
        <g style={{ transform: `rotate(${-(turn ?? 0)}deg)`, transformOrigin: "160px 160px", transition: "transform 120ms linear" }}>
          {TICKS.map((d) => (
            <line
              key={d} x1="160" x2="160" y1="16" y2={d % 30 === 0 ? 32 : 24} transform={`rotate(${d} 160 160)`}
              stroke={d === 0 ? "#dc2626" : d % 30 === 0 ? "#0f172a" : "#94a3b8"} strokeWidth={d % 30 === 0 ? 3 : 1.5}
            />
          ))}
          {DEGREES.map((d) => (
            <text key={d} x="160" y="46" transform={`rotate(${d} 160 160)`} textAnchor="middle" fontSize="11" fontWeight="600" fill="#64748b">{d}</text>
          ))}
          {DIRECTIONS.map(([name, , s], i) => (
            <text
              key={name} x="160" y={i % 2 ? 72 : 78} transform={`rotate(${i * 45} 160 160)`} textAnchor="middle"
              fontSize={i % 2 ? 14 : 26} fontWeight="800" fill={i === 0 ? "#dc2626" : i % 2 ? "#64748b" : "#0f172a"}
            >
              {s}
            </text>
          ))}
          <polygon points="160,90 172,160 148,160" fill="#dc2626" />
          <polygon points="160,230 172,160 148,160" fill="#334155" />
          <circle cx="160" cy="160" r="9" fill="#ffffff" stroke="#0f172a" strokeWidth="4" />
        </g>
        <polygon points="160,26 151,4 169,4" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.5" />
      </svg>

      {needsPermission() && !started && heading === null && (
        <button type="button" onClick={start} className="btn-primary btn-md"><Navigation className="h-4 w-4" /> Start compass</button>
      )}
      <p className="max-w-xs text-xs text-ink-muted">
        {message || "Hold the phone flat, away from metal, with its top edge pointing the way the property faces."}
      </p>
    </div>
  );
}
