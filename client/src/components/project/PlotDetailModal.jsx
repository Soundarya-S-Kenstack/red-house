import { MapPin, Pencil, ToggleLeft, ToggleRight, Check, X } from "lucide-react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import { formatINR } from "../../lib/format";
import { FurnitureChips } from "../postproperty/FurniturePicker";

const dim = (ft, inch) => {
  if (ft == null && inch == null) return null;
  const f = ft != null ? `${ft} ft` : "";
  const i = inch != null ? `${inch} in` : "";
  return [f, i].filter(Boolean).join(" ") || "—";
};

export default function PlotDetailModal({ plot, open, onClose, canManage, onEdit, onToggleStatus }) {
  if (!plot) return null;

  const sold = plot.status === "sold";
  const isHouse = plot.propertyType === "house";

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Plot Specification — Site #${plot.siteNumber}`}
      footer={
        canManage ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={sold ? <ToggleLeft className="h-4 w-4 text-emerald-600" /> : <ToggleRight className="h-4 w-4 text-red-600" />}
              onClick={onToggleStatus}
            >
              Mark {sold ? "Available" : "Sold"}
            </Button>
            <Button size="sm" leftIcon={<Pencil className="h-4 w-4" />} onClick={onEdit}>
              Edit Plot
            </Button>
          </div>
        ) : null
      }
    >
      {/* Header status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 rounded-xl border border-line bg-surface-muted/60 p-4">
        <div className="flex items-center gap-3">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl font-bold ${
            sold ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
          }`}>
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-ink-muted">Site Number</div>
            <div className="text-lg font-extrabold text-ink">Site #{plot.siteNumber}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider ${
            sold ? "bg-red-500 text-white shadow-sm" : "bg-emerald-500 text-white shadow-sm"
          }`}>
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            {sold ? "🔴 Sold" : "🟢 Available"}
          </span>
          <span className="inline-flex items-center rounded-full bg-brand/10 text-brand px-3 py-1.5 text-xs font-bold capitalize">
            {plot.propertyType === "house" ? "🏠 House" : "🌳 Land"}
          </span>
        </div>
      </div>

      {/* Grid of properties */}
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Fact label="Site Number" value={`#${plot.siteNumber}`} />
        <Fact label="Property Type" value={plot.propertyType === "house" ? "House" : "Land"} />
        <Fact label="Facing" value={plot.facing || "—"} />
        <Fact label="Length" value={dim(plot.lengthFt, plot.lengthIn) || "—"} />
        <Fact label="Width" value={dim(plot.widthFt, plot.widthIn) || "—"} />

        {!isHouse ? (
          <>
            <Fact label="Area (in Cents)" value={plot.areaCents != null ? `${plot.areaCents} Cents` : "—"} />
            <Fact label="Rate" value={plot.rate != null ? formatINR(plot.rate) : "—"} />
            <Fact label="Total Price" value={plot.totalPrice != null ? formatINR(plot.totalPrice) : "—"} />
            <Fact
              label="Negotiable"
              value={plot.negotiable ? "Yes (Negotiable)" : "No (Fixed)"}
              badge={plot.negotiable}
            />
          </>
        ) : (
          <>
            <Fact label="Land Area (in Cents)" value={plot.landAreaCents != null ? `${plot.landAreaCents} Cents` : "—"} />
            <Fact label="Built-up Area (Sq. Ft.)" value={plot.builtupSqft != null ? `${plot.builtupSqft} Sq. Ft.` : "—"} />
            <Fact label="Bedrooms" value={plot.bedrooms != null ? `${plot.bedrooms} BHK` : "—"} />
            <Fact label="Rate" value={plot.rate != null ? formatINR(plot.rate) : "—"} />
            <Fact
              label="Negotiable"
              value={plot.negotiable ? "Yes (Negotiable)" : "No (Fixed)"}
              badge={plot.negotiable}
            />
          </>
        )}
      </dl>

      {plot.amenities?.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">Furniture & Fittings</div>
          <FurnitureChips codes={plot.amenities} />
        </div>
      )}

      {plot.notes && (
        <div className="mt-5 rounded-xl border border-line bg-surface-muted/50 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-ink-muted">Additional Remarks / Notes</div>
          <p className="mt-1 text-sm text-ink-secondary leading-relaxed">{plot.notes}</p>
        </div>
      )}
    </Modal>
  );
}

function Fact({ label, value, badge, className = "" }) {
  return (
    <div className="rounded-xl border border-line/60 bg-white p-3.5 shadow-sm">
      <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">{label}</div>
      <div className={`mt-1 text-sm font-bold text-ink ${className}`}>
        {badge !== undefined ? (
          <span className={`inline-flex items-center gap-1 font-semibold ${badge ? "text-emerald-700" : "text-ink-secondary"}`}>
            {badge ? <Check className="h-4 w-4 text-emerald-600" /> : <X className="h-4 w-4 text-ink-muted" />}
            {value}
          </span>
        ) : (
          value ?? "—"
        )}
      </div>
    </div>
  );
}