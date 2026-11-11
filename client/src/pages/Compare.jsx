import { Link } from "react-router-dom";
import { Check, Minus, X } from "lucide-react";
import Container from "../components/common/Container";
import EmptyState from "../components/common/EmptyState";
import { useCompareStore } from "../store/useCompareStore";
import { useAllProperties, useAllProjects } from "../hooks/useProperties";
import { formatArea, formatBHK, formatPossession, formatPropertyAge, formatRange } from "../lib/format";
import { useMemo } from "react";
import { BilingualField, BilingualJoin, BilingualText } from "../components/common/Bilingual";
import { useAmenityRows, usePropertyFacing } from "../hooks/useMasterData";
import { FURNISHING_TA, facingPair, pairFromMaster } from "../lib/bilingual";

export default function Compare() {
  const { ids, remove, clear } = useCompareStore();
  const pool = [...useAllProperties(), ...useAllProjects()];
  const items = useMemo(() => ids.map((id) => pool.find((p) => p.id === id)).filter(Boolean), [ids, pool]);
  // Facing is stored as a plain English string, so its Tamil is resolved
  // through the master list. Declared before the early return below so the
  // hook order stays stable.
  const facingRows = usePropertyFacing();
  const amenityRows = useAmenityRows();
  if (!items.length) {
    return <Container className="py-16"><EmptyState title="Nothing to compare" description="Add up to 4 properties to compare side-by-side." action={<Link to="/buy" className="btn-primary btn-md">Browse Buy</Link>} /></Container>;
  }

  const rows = [
    ["Image", (p) => <img src={p.images?.[0]} alt={p.title} className="w-full h-32 object-cover rounded-lg" />],
    ["Title", (p) => <Link to={`/property/${p.slug}`} className="font-semibold text-ink hover:text-brand">{p.title}</Link>],
    ["Price", (p) => <span className="font-semibold text-brand-accentDark">{formatRange(p.priceMin, p.priceMax)}</span>],
    ["Configuration", (p) => formatBHK(p.bhk) || "—"],
    ["Area", (p) => formatArea(p.areaMin, p.areaMax, p.areaUnit)],
    ["Type", (p) => (p.type ? <BilingualField row={p} field="type" /> : "—")],
    ["City", (p) => (p.locality || p.city ? <BilingualJoin row={p} fields={["locality", "city"]} /> : "—")],
    ["Facing", (p) => (p.facing ? <BilingualText pair={facingPair(facingRows, p.facing)} /> : "—")],
    ["Furnishing", (p) => (p.furnishing ? <BilingualText pair={{ en: p.furnishing, ta: FURNISHING_TA[p.furnishing] || "" }} /> : "—")],
    ["Possession", (p) => formatPossession(p.possession, p.possessionStatus)],
    ["Age", (p) => formatPropertyAge(p) || "—"],
    ["RERA", (p) => p.rera ? <Check className="w-4 h-4 text-success" /> : <Minus className="w-4 h-4 text-ink-muted" />],
    ["Verified", (p) => p.verified ? <Check className="w-4 h-4 text-success" /> : <Minus className="w-4 h-4 text-ink-muted" />],
  ];

  return (
    <Container className="py-8">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Compare Properties</h1>
        <button onClick={clear} className="text-sm text-danger hover:underline">Clear all</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-surface-muted p-3 text-left border-r border-line min-w-[140px]">Field</th>
              {items.map((p) => (
                <th key={p.id} className="p-3 border-l border-line min-w-[220px]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-ink font-semibold text-left">{p.title}</div>
                    <button onClick={() => remove(p.id)} className="text-ink-muted hover:text-danger"><X className="w-4 h-4" /></button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, render]) => (
              <tr key={label} className="border-t border-line">
                <td className="sticky left-0 bg-white z-10 p-3 font-medium text-ink-secondary border-r border-line whitespace-nowrap">{label}</td>
                {items.map((p) => <td key={p.id} className="p-3 border-l border-line align-top">{render(p)}</td>)}
              </tr>
            ))}
            <tr className="border-t border-line">
              <td className="sticky left-0 bg-white z-10 p-3 font-medium text-ink-secondary border-r border-line">Amenities</td>
              {items.map((p) => (
                <td key={p.id} className="p-3 border-l border-line align-top">
                  <div className="flex flex-wrap gap-1">
                    {(p.amenities || []).slice(0, 8).map((id) => {
                      // Amenity codes resolve against the master table, so
                      // the label and its Tamil both come from the database.
                      const a = pairFromMaster(amenityRows, id, ["code", "label"]);
                      return (
                        <span key={id} className="text-[10px] px-1.5 py-0.5 rounded bg-brand-light text-brand-dark">
                          {a.en || id}
                          {a.ta && a.ta !== a.en && <span lang="ta" className="ml-1 opacity-75">{a.ta}</span>}
                        </span>
                      );
                    })}
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </Container>
  );
}
