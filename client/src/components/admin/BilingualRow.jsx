import { Plus } from "lucide-react";
import { useState } from "react";

/**
 * Shared presentation bits for the bilingual master-data lists.
 *
 * `NameCell` renders English and Tamil side by side (the layout the admin
 * screenshot asked for) and degrades to just the English name when no Tamil
 * translation has been entered yet — which is the state every pre-existing row
 * starts in after the v17 migration.
 */
export function NameCell({ name, nameTa, className = "" }) {
  return (
    <span className={`flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}>
      <span className="truncate text-ink">{name}</span>
      {nameTa && <span className="truncate text-ink-muted text-[0.92em]" lang="ta">{nameTa}</span>}
    </span>
  );
}

/**
 * Inline "add a row" control with the two name fields side by side. Used at the
 * foot of every list so the common case (adding one entry) never needs a modal.
 */
export function AddBilingualRow({
  onAdd,
  namePlaceholder = "English name",
  nameTaPlaceholder = "Tamil name",
  submitLabel = "Add",
  size = "sm",
  className = "",
}) {
  const [name, setName] = useState("");
  const [nameTa, setNameTa] = useState("");
  const [saving, setSaving] = useState(false);

  const height = size === "xs" ? "h-8 text-xs" : "h-9 text-sm";

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const ok = await onAdd({ name: trimmed, nameTa: nameTa.trim() });
      // Only clear when the caller reports success, so a rejected add doesn't
      // throw away what the admin typed.
      if (ok !== false) {
        setName("");
        setNameTa("");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className={`flex flex-wrap items-center gap-2 ${className}`}>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={namePlaceholder}
        className={`min-w-0 flex-1 basis-32 rounded-lg border border-line px-2.5 ${height}`}
      />
      <input
        value={nameTa}
        onChange={(e) => setNameTa(e.target.value)}
        placeholder={nameTaPlaceholder}
        lang="ta"
        className={`min-w-0 flex-1 basis-32 rounded-lg border border-line px-2.5 ${height}`}
      />
      <button
        type="submit"
        disabled={!name.trim() || saving}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-admin/10 px-2.5 py-1.5 text-xs font-semibold text-admin transition hover:bg-admin/20 disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" /> {submitLabel}
      </button>
    </form>
  );
}
