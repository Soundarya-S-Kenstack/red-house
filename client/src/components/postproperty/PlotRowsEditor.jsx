import { Plus, Trash2 } from "lucide-react";
import Input from "../common/Input";
import Select from "../common/Select";
import { cn } from "../../lib/cn";
import { bilingualLabel } from "../../lib/bilingual";
import { usePropertyFacing } from "../../hooks/useMasterData";
import FurniturePicker from "./FurniturePicker";

/**
 * Per-site rows for a project — the full plot specification, matching
 * PlotFormModal on the project page so a site can be entered completely at
 * posting time instead of being filled in afterwards.
 *
 * Every plot carries: site number, property type (Land | House), status,
 * facing, rate, length × width (ft/in) and a negotiable flag. The remaining
 * fields depend on type:
 *   Land  — area (cents), total price
 *   House — land area (cents), built-up area (sq.ft), bedrooms
 *
 * The compact row shows the identifying fields; the rest live in a collapsible
 * panel so a 50-site layout stays readable.
 */


const emptyPlot = {
  siteNumber: "",
  propertyType: "land",
  status: "available",
  facing: "",
  rate: "",
  negotiable: false,
  lengthFt: "",
  lengthIn: "",
  widthFt: "",
  widthIn: "",
  // Land
  areaCents: "",
  totalPrice: "",
  // House
  landAreaCents: "",
  builtupSqft: "",
  bedrooms: "",
  // Furniture codes from the master amenities list (group "furniture").
  amenities: [],
};

function Stat({ label, value, tone }) {
  const toneCls =
    tone === "emerald" ? "text-emerald-600" : tone === "red" ? "text-red-600" : "text-slate-900";
  return (
    <div className="flex items-baseline gap-2">
      <span className={cn("text-lg font-extrabold tabular-nums leading-none", toneCls)}>{value}</span>
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</span>
    </div>
  );
}

/** Feet + inches pair, e.g. Length 40 ft 6 in. */
export function DimensionInput({ label, ft, inch, onFt, onIn }) {
  return (
    <div>
      <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">{label}</div>
      <div className="grid grid-cols-2 gap-2">
        <Input aria-label={`${label} in feet`} placeholder="ft" type="number" min={0} value={ft} onChange={(e) => onFt(e.target.value)} />
        <Input aria-label={`${label} in inches`} placeholder="in" type="number" min={0} max={11} value={inch} onChange={(e) => onIn(e.target.value)} />
      </div>
    </div>
  );
}

export default function PlotRowsEditor({ plots, onChange }) {
  const facingRows = usePropertyFacing();
  const setRow = (i, patch) =>
    onChange(plots.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const addRow = () => onChange([...plots, { ...emptyPlot }]);
  const removeRow = (i) => onChange(plots.filter((_, idx) => idx !== i));

  const available = plots.filter((p) => p.status === "available").length;

  return (
    <div className="space-y-4">
      {plots.length > 0 && (
        <div className="flex flex-wrap items-center gap-5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5">
          <Stat label="Total sites" value={plots.length} />
          <span className="h-8 w-px bg-slate-200" />
          <Stat label="Available" value={available} tone="emerald" />
          <span className="h-8 w-px bg-slate-200" />
          <Stat label="Sold" value={plots.length - available} tone="red" />
        </div>
      )}

      <div className="space-y-3">
        {plots.map((p, i) => {
          const isHouse = p.propertyType === "house";
          return (
            <div
              key={i}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
            >
              {/* Status accent rail */}
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-y-0 left-0 w-1",
                  p.status === "sold" ? "bg-red-500" : "bg-emerald-500"
                )}
              />

              {/* Identity row */}
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 py-3 pl-4 pr-3 sm:pl-5 sm:grid-cols-2 lg:grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
                <span className="hidden h-10 shrink-0 items-center lg:flex">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-600">
                    {i + 1}
                  </span>
                </span>

                <Input
                  label="Site No. *"
                  value={p.siteNumber}
                  onChange={(e) => setRow(i, { siteNumber: e.target.value })}
                  placeholder="e.g. 12A"
                />
                <Select
                  label="Property Type"
                  value={p.propertyType}
                  onChange={(e) => setRow(i, { propertyType: e.target.value })}
                  options={[
                    { value: "land", label: "Land" },
                    { value: "house", label: "House" },
                  ]}
                />
                <Select
                  label="Facing"
                  value={p.facing}
                  onChange={(e) => setRow(i, { facing: e.target.value })}
                  options={[{ value: "", label: "Not specified" }, ...facingRows.map((r) => ({ value: r.name, label: bilingualLabel(r) }))]}
                />
                <Select
                  label="Status"
                  value={p.status}
                  onChange={(e) => setRow(i, { status: e.target.value })}
                  options={[
                    { value: "available", label: "Available" },
                    { value: "sold", label: "Sold" },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => removeRow(i)}
                  aria-label={`Remove site ${p.siteNumber || i + 1}`}
                  className="h-10 w-10 shrink-0 self-end justify-self-end rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Type-specific fields — always visible */}
              <div className="border-t border-slate-100 bg-slate-50/40 px-5 py-4 space-y-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {isHouse ? "House details" : "Land details"}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      label="Rate (₹)"
                      type="number"
                      value={p.rate}
                      onChange={(e) => setRow(i, { rate: e.target.value })}
                      placeholder="e.g. 250000"
                    />
                    {!isHouse && (
                      <>
                        <Input
                          label="Area (Cents)"
                          type="number"
                          value={p.areaCents}
                          onChange={(e) => setRow(i, { areaCents: e.target.value })}
                          placeholder="e.g. 3.5"
                        />
                        <Input
                          label="Total Price (₹)"
                          type="number"
                          value={p.totalPrice}
                          onChange={(e) => setRow(i, { totalPrice: e.target.value })}
                          placeholder="e.g. 875000"
                        />
                      </>
                    )}
                    {isHouse && (
                      <>
                        <Input
                          label="Land Area (Cents)"
                          type="number"
                          value={p.landAreaCents}
                          onChange={(e) => setRow(i, { landAreaCents: e.target.value })}
                          placeholder="e.g. 4"
                        />
                        <Input
                          label="Built-up Area (Sq. Ft.)"
                          type="number"
                          value={p.builtupSqft}
                          onChange={(e) => setRow(i, { builtupSqft: e.target.value })}
                          placeholder="e.g. 1450"
                        />
                      </>
                    )}
                  </div>

                  <div className={cn("grid gap-3 sm:grid-cols-2", isHouse && "lg:grid-cols-[1fr_1fr_160px]")}>
                    <DimensionInput
                      label="Length"
                      ft={p.lengthFt}
                      inch={p.lengthIn}
                      onFt={(v) => setRow(i, { lengthFt: v })}
                      onIn={(v) => setRow(i, { lengthIn: v })}
                    />
                    <DimensionInput
                      label="Width"
                      ft={p.widthFt}
                      inch={p.widthIn}
                      onFt={(v) => setRow(i, { widthFt: v })}
                      onIn={(v) => setRow(i, { widthIn: v })}
                    />
                    {isHouse && (
                      <Input
                        label="Bedrooms"
                        type="number"
                        min={0}
                        value={p.bedrooms}
                        onChange={(e) => setRow(i, { bedrooms: e.target.value })}
                        placeholder="e.g. 3"
                      />
                    )}
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-300">
                    <input
                      type="checkbox"
                      checked={!!p.negotiable}
                      onChange={(e) => setRow(i, { negotiable: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    Price is negotiable
                  </label>

                  <FurniturePicker
                    selected={p.amenities || []}
                    onChange={(v) => setRow(i, { amenities: v })}
                  />
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={addRow}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 text-sm font-bold text-slate-600 transition hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-600 sm:w-auto sm:px-6"
      >
        <Plus className="w-4 h-4" /> Add site
      </button>

      {plots.length === 0 && (
        <p className="text-xs text-slate-500">
          Add each site to build the interactive plot map. Leave empty if this project has no individual sites.
        </p>
      )}
    </div>
  );
}
