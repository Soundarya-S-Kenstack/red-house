import { useState } from "react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import Input from "../common/Input";
import Select from "../common/Select";
import { api } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { DimensionInput } from "../postproperty/PlotRowsEditor";
import { bilingualLabel } from "../../lib/bilingual";
import { usePropertyFacing } from "../../hooks/useMasterData";
import FurniturePicker from "../postproperty/FurniturePicker";

const TYPE_OPTIONS = [
  { value: "land", label: "Land" },
  { value: "house", label: "House" },
];

const STATUS_OPTIONS = [
  { value: "available", label: "Available" },
  { value: "sold", label: "Sold" },
];

const emptyForm = {
  siteNumber: "",
  propertyType: "land",
  status: "available",
  facing: "",
  rate: "",
  totalPrice: "",
  areaCents: "",
  negotiable: false,
  landAreaCents: "",
  builtupSqft: "",
  lengthFt: "",
  lengthIn: "",
  widthFt: "",
  widthIn: "",
  bedrooms: "",
  amenities: [],
  notes: "",
};

const toForm = (plot) => {
  if (!plot) return { ...emptyForm };
  const out = { ...emptyForm };
  for (const k of Object.keys(emptyForm)) {
    if (plot[k] === null || plot[k] === undefined) continue;
    out[k] = typeof plot[k] === "boolean" || Array.isArray(plot[k]) ? plot[k] : String(plot[k]);
  }
  return out;
};

const numOrNull = (v) => {
  if (v === "" || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export default function PlotFormModal({ open, projectId, plot, onClose, onSaved }) {
  const facingRows = usePropertyFacing();
  const facingOptions = [
    { value: "", label: "Select facing" },
    ...facingRows.map((r) => ({ value: r.name, label: bilingualLabel(r) })),
  ];
  const isEdit = !!plot;
  const [f, setF] = useState(() => toForm(plot));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const toast = useUiStore((s) => s.showToast);

  const set = (k, v) => setF((prev) => ({ ...prev, [k]: v }));

  const isHouse = f.propertyType === "house";

  const validate = () => {
    const e = {};
    if (!String(f.siteNumber).trim()) e.siteNumber = "Site number is required";
    if (!["land", "house"].includes(f.propertyType)) e.propertyType = "Choose a type";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    const payload = {
      siteNumber: String(f.siteNumber).trim(),
      propertyType: f.propertyType,
      status: f.status,
      facing: f.facing || null,
      rate: numOrNull(f.rate),
      negotiable: !!f.negotiable,
      notes: f.notes || null,
      amenities: f.amenities,
      // Length × Width applies to Land and House sites alike.
      lengthFt: numOrNull(f.lengthFt),
      lengthIn: numOrNull(f.lengthIn),
      widthFt: numOrNull(f.widthFt),
      widthIn: numOrNull(f.widthIn),
    };
    if (isHouse) {
      Object.assign(payload, {
        landAreaCents: numOrNull(f.landAreaCents),
        builtupSqft: numOrNull(f.builtupSqft),
        bedrooms: numOrNull(f.bedrooms),
      });
    } else {
      Object.assign(payload, {
        areaCents: numOrNull(f.areaCents),
        totalPrice: numOrNull(f.totalPrice),
      });
    }

    setSaving(true);
    try {
      const saved = isEdit
        ? await api.put(`/plots/${plot.id}`, payload)
        : await api.post(`/projects/${projectId}/plots`, payload);
      onSaved?.(saved);
    } catch (err) {
      toast(err?.message || "Failed to save plot", "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? `Edit Plot #${plot.siteNumber}` : "Add Plot"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={submit} loading={saving}>{isEdit ? "Save changes" : "Add plot"}</Button>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Site number"
            value={f.siteNumber}
            onChange={(e) => set("siteNumber", e.target.value)}
            error={errors.siteNumber}
            placeholder="e.g. 12"
          />
          <Select
            label="Property type"
            options={TYPE_OPTIONS}
            value={f.propertyType}
            onChange={(e) => set("propertyType", e.target.value)}
          />
          <Select
            label="Status"
            options={STATUS_OPTIONS}
            value={f.status}
            onChange={(e) => set("status", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            label="Facing"
            options={facingOptions}
            value={f.facing}
            onChange={(e) => set("facing", e.target.value)}
          />
          <Input
            label="Rate (₹)"
            type="number"
            inputMode="decimal"
            value={f.rate}
            onChange={(e) => set("rate", e.target.value)}
            placeholder="e.g. 1500000"
          />
          <label className="flex items-end pb-2 gap-2 text-sm text-ink-secondary">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-line accent-brand"
              checked={!!f.negotiable}
              onChange={(e) => set("negotiable", e.target.checked)}
            />
            Negotiable
          </label>
        </div>

        {!isHouse && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Area (cents)"
              type="number"
              inputMode="decimal"
              value={f.areaCents}
              onChange={(e) => set("areaCents", e.target.value)}
            />
            <Input
              label="Total price (₹)"
              type="number"
              inputMode="decimal"
              value={f.totalPrice}
              onChange={(e) => set("totalPrice", e.target.value)}
            />
          </div>
        )}

        {isHouse && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Land area (cents)"
                type="number"
                inputMode="decimal"
                value={f.landAreaCents}
                onChange={(e) => set("landAreaCents", e.target.value)}
              />
              <Input
                label="Built-up area (sq.ft)"
                type="number"
                inputMode="decimal"
                value={f.builtupSqft}
                onChange={(e) => set("builtupSqft", e.target.value)}
              />
              <Input
                label="Bedrooms"
                type="number"
                inputMode="numeric"
                value={f.bedrooms}
                onChange={(e) => set("bedrooms", e.target.value)}
              />
            </div>
          </>
        )}

        <div>
          <label className="block text-sm font-medium text-ink mb-1">
            {isHouse ? "Plot dimensions" : "Land dimensions"}
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DimensionInput label="Length" ft={f.lengthFt} inch={f.lengthIn} onFt={(v) => set("lengthFt", v)} onIn={(v) => set("lengthIn", v)} />
            <DimensionInput label="Width" ft={f.widthFt} inch={f.widthIn} onFt={(v) => set("widthFt", v)} onIn={(v) => set("widthIn", v)} />
          </div>
        </div>

        <FurniturePicker selected={f.amenities} onChange={(v) => set("amenities", v)} />

        <div>
          <label className="block text-sm font-medium text-ink mb-1">Notes (optional)</label>
          <textarea
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-brand"
            rows={3}
            value={f.notes}
            onChange={(e) => set("notes", e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
