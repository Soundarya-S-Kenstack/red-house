import { useMemo, useState } from "react";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import Button from "../common/Button";
import PlotDetailModal from "./PlotDetailModal";
import PlotFormModal from "./PlotFormModal";
import ConfirmDialog from "./ConfirmDialog";
import { api } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { useCatalogStore } from "../../store/useCatalogStore";

const numericKey = (s) => {
  const n = parseInt(String(s ?? ""), 10);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
};

export default function PlotMap({ project, canManage = false }) {
  const initialPlots = useMemo(
    () => [...(project?.plots || [])].sort(
      (a, b) => a.sortOrder - b.sortOrder || numericKey(a.siteNumber) - numericKey(b.siteNumber)
    ),
    [project?.plots]
  );

  const [plots, setPlots] = useState(initialPlots);
  const [viewing, setViewing] = useState(null); // plot
  const [editing, setEditing] = useState(null); // { plot } or { create: true }
  const [confirmDel, setConfirmDel] = useState(null);
  const toast = useUiStore((s) => s.showToast);
  const syncProject = useCatalogStore((s) => s.updateProject);

  const syncPlots = (nextPlots) => {
    setPlots(nextPlots);
    if (project?.id != null) syncProject({ id: project.id, plots: nextPlots });
  };

  // Keep local plots in sync when catalog reloads.
  const [lastProjectId, setLastProjectId] = useState(project?.id);
  if (project?.id !== lastProjectId) {
    setLastProjectId(project?.id);
    setPlots(initialPlots);
  }

  const applyUpdate = (updated) =>
    syncPlots(plots.map((p) => (p.id === updated.id ? updated : p)));

  const applyCreate = (created) =>
    syncPlots(
      [...plots, created].sort(
        (a, b) => a.sortOrder - b.sortOrder || numericKey(a.siteNumber) - numericKey(b.siteNumber)
      )
    );

  const applyDelete = (id) => syncPlots(plots.filter((p) => p.id !== id));

  const toggleStatus = async (plot) => {
    const next = plot.status === "sold" ? "available" : "sold";
    try {
      const updated = await api.put(`/plots/${plot.id}/status`, { status: next });
      applyUpdate(updated);
      toast(`Marked ${next}`, "success");
      if (viewing?.id === plot.id) setViewing(updated);
    } catch (e) {
      toast(e?.message || "Failed to update status", "danger");
    }
  };

  const deletePlot = async (plot) => {
    try {
      await api.delete(`/plots/${plot.id}`);
      applyDelete(plot.id);
      toast("Plot deleted", "success");
      setConfirmDel(null);
      if (viewing?.id === plot.id) setViewing(null);
    } catch (e) {
      toast(e?.message || "Failed to delete plot", "danger");
    }
  };

  const filteredPlots = plots;

  return (
    <section className="card rounded-3xl border border-line p-6 shadow-sm sm:p-8">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-ink mb-4">Plot Details</h2>
        </div>
        <div className="flex items-center gap-6 text-sm font-extrabold uppercase tracking-widest text-slate-500">
          <span className="inline-flex items-center gap-2.5">
            <span className="h-4 w-4 rounded-full bg-emerald-500" /> Available
          </span>
          <span className="inline-flex items-center gap-2.5">
            <span className="h-4 w-4 rounded-full bg-red-600" /> Sold
          </span>
        </div>

        {canManage && (
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ create: true })}>
            Add New Plot
          </Button>
        )}
      </div>

      {filteredPlots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface-muted/30 p-10 text-center text-sm text-ink-muted">
          No plots have been added for this project yet.
          {plots.length === 0 && canManage && (
            <>
              {" "}
              <button className="text-brand font-bold underline ml-1" onClick={() => setEditing({ create: true })}>
                Add the first plot
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-x-6 gap-y-5 sm:grid-cols-4 md:grid-cols-5">
          {filteredPlots.map((plot) => (
            <PlotTile
              key={plot.id}
              plot={plot}
              onView={() => setViewing(plot)}
              onEdit={canManage ? () => setEditing({ plot }) : null}
              onToggle={canManage ? () => toggleStatus(plot) : null}
              onDelete={canManage ? () => setConfirmDel(plot) : null}
            />
          ))}
        </div>
      )}

      <p className="mt-9 text-center text-base font-extrabold uppercase tracking-[0.12em] text-slate-400">
        Click on any plot box to view detailed specification
      </p>

      <PlotDetailModal
        plot={viewing}
        open={!!viewing}
        onClose={() => setViewing(null)}
        canManage={canManage}
        onEdit={() => {
          setEditing({ plot: viewing });
          setViewing(null);
        }}
        onToggleStatus={() => toggleStatus(viewing)}
      />

      {editing && (
        <PlotFormModal
          open={true}
          projectId={project.id}
          plot={editing.plot || null}
          onClose={() => setEditing(null)}
          onSaved={(row) => {
            if (editing.plot) applyUpdate(row);
            else applyCreate(row);
            toast(editing.plot ? "Plot updated" : "Plot added", "success");
            setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!confirmDel}
        title="Delete plot?"
        message={confirmDel ? `Plot #${confirmDel.siteNumber} will be removed permanently.` : ""}
        confirmLabel="Delete"
        tone="danger"
        onCancel={() => setConfirmDel(null)}
        onConfirm={() => deletePlot(confirmDel)}
      />
    </section>
  );
}

function PlotTile({ plot, onView, onEdit, onToggle, onDelete }) {
  const sold = plot.status === "sold";

  // Status is carried by colour alone (green = available, red = sold), so the
  // tile stays a clean icon + site number as in the approved design.
  const base = sold
    ? "border-red-200 bg-red-50 text-red-800 hover:border-red-400 hover:bg-red-100"
    : "border-emerald-200 bg-emerald-50/60 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100/70";

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onView}
        className={`relative flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${base}`}
        aria-label={`Plot ${plot.siteNumber} — ${sold ? "sold" : "available"}`}
      >
        <MapPin className="h-8 w-8" strokeWidth={2.25} aria-hidden="true" />
        <span className="text-xl font-extrabold tracking-tight">{plot.siteNumber}</span>
      </button>

      {(onEdit || onToggle || onDelete) && (
        <div className="pointer-events-none absolute -top-2 -right-2 flex gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 z-10">
          {onEdit && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onEdit(); }}
              className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full bg-white text-ink shadow-md ring-1 ring-line hover:bg-brand hover:text-white"
              title="Edit"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full bg-white text-danger shadow-md ring-1 ring-line hover:bg-danger hover:text-white"
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className={`mt-1.5 w-full rounded-lg py-1 text-[10px] font-extrabold uppercase tracking-wider transition ${
            sold
              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
              : "bg-red-100 text-red-800 hover:bg-red-200"
          }`}
        >
          Mark {sold ? "Available" : "Sold"}
        </button>
      )}
    </div>
  );
}

