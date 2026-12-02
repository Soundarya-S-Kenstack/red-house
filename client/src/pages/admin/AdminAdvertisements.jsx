import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Eye, EyeOff, ExternalLink, Upload, X } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import Modal from "../../components/common/Modal";
import Dropdown from "../../components/common/Dropdown";
import DatePicker from "../../components/common/DatePicker";
import { PageHeader, TableCard, Thead, Th, Tbody, Tr, Td, DataState } from "../../components/admin/ui";

const EMPTY = {
  placement: "hero_popup",
  title: "",
  image_url: "",
  link_url: "",
  content: "",
  is_active: true,
  start_date: "",
  end_date: "",
};

const inputCls = "w-full rounded-lg border-line focus:border-admin focus:ring-admin text-sm";

export default function AdminAdvertisements() {
  const [rows, setRows] = useState(undefined);
  const [loadError, setLoadError] = useState(false);
  const [editor, setEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(null);
  const toast = useUiStore((s) => s.showToast);

  const load = () => {
    setRows(undefined);
    setLoadError(false);
    adminApi.ads().then((res) => setRows(res.data ?? []))
      .catch(() => setLoadError(true));
  };
  useEffect(load, []);

  const openNew = () => setEditor({ mode: "new", data: { ...EMPTY } });
  const openEdit = (a) => setEditor({ mode: "edit", data: {
    ...EMPTY, ...a,
    is_active: !!a.is_active,
    start_date: a.start_date ?? "",
    end_date: a.end_date ?? "",
  }});
  const setField = (k, v) => setEditor((p) => ({ ...p, data: { ...p.data, [k]: v } }));

  const submit = async () => {
    setSaving(true);
    try {
      const payload = { ...editor.data };
      if (!payload.start_date) delete payload.start_date;
      if (!payload.end_date) delete payload.end_date;
      if (editor.mode === "new") {
        await adminApi.createAd(payload);
        toast("Ad created", "success");
      } else {
        await adminApi.updateAd(editor.data.id, payload);
        toast("Ad updated", "success");
      }
      setEditor(null);
      load();
    } catch (e) {
      toast(e.message || "Save failed", "danger");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (a) => {
    setBusy(a.id);
    try {
      await adminApi.updateAd(a.id, { is_active: !a.is_active });
      setRows((s) => s.map((x) => x.id === a.id ? { ...x, is_active: !a.is_active ? 1 : 0 } : x));
    } catch (e) {
      toast(e.message || "Update failed", "danger");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (a) => {
    if (!confirm(`Delete ad "${a.title || a.placement}"?`)) return;
    setBusy(a.id);
    try {
      await adminApi.deleteAd(a.id);
      setRows((s) => s.filter((x) => x.id !== a.id));
      toast("Ad deleted", "success");
    } catch (e) {
      toast(e.message || "Delete failed", "danger");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Advertisements"
        subtitle="Hero popup + below-search-bar ads — add as many below-search ads as you like; they rotate as a slider"
        actions={<Button size="sm" onClick={openNew}><Plus className="w-4 h-4 mr-1" /> New Ad</Button>}
      />

      <DataState rows={rows} empty={{ title: "No advertisements yet" }} error={loadError} onRetry={load}>
        <TableCard>
          <Thead>
            <Th>Placement</Th>
            <Th>Title</Th>
            <Th>Link</Th>
            <Th>Window</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </Thead>
          <Tbody>
            {rows?.map((a) => (
              <Tr key={a.id}>
                <Td>
                  <Badge tone={a.placement === "hero_popup" ? "info" : "warning"}>
                    {a.placement === "hero_popup" ? "Hero Popup" : "Below Search"}
                  </Badge>
                </Td>
                <Td>
                  <div className="font-medium">{a.title || "—"}</div>
                  {a.content && <div className="text-xs text-ink-muted line-clamp-1 max-w-sm">{a.content}</div>}
                </Td>
                <Td>
                  {a.link_url
                    ? <a href={a.link_url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline text-xs inline-flex items-center gap-1">Open <ExternalLink className="w-3 h-3" /></a>
                    : <span className="text-xs text-ink-muted">—</span>}
                </Td>
                <Td className="text-xs text-ink-secondary">
                  {a.start_date || "—"} → {a.end_date || "—"}
                </Td>
                <Td>
                  {a.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
                </Td>
                <Td>
                  <div className="flex items-center justify-end gap-1">
                    <button
                      title={a.is_active ? "Deactivate" : "Activate"}
                      disabled={busy === a.id}
                      onClick={() => toggleActive(a)}
                      className={`p-1.5 rounded-md hover:bg-admin-light/60 disabled:opacity-40 ${a.is_active ? "text-emerald-600" : "text-ink-muted"}`}
                    >
                      {a.is_active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button title="Edit" onClick={() => openEdit(a)} className="p-1.5 rounded-md text-admin hover:bg-emerald-50">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button title="Delete" disabled={busy === a.id} onClick={() => remove(a)} className="p-1.5 rounded-md text-danger hover:bg-red-50 disabled:opacity-40">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </TableCard>
      </DataState>

      {editor && (
        <Modal
          open={!!editor}
          onClose={() => setEditor(null)}
          title={editor.mode === "new" ? "New Advertisement" : "Edit Advertisement"}
          size="lg"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditor(null)} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={submit} loading={saving}>
                {editor.mode === "new" ? "Create ad" : "Save changes"}
              </Button>
            </div>
          }
        >
          <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Placement *">
              <Dropdown
                value={editor.data.placement}
                onChange={(e) => setField("placement", e.target.value)}
                tone="admin"
                aria-label="Placement"
                options={[{ value: "hero_popup", label: "Hero Popup" }, { value: "below_search", label: "Below Search Bar" }]}
              />
            </Field>
            <Field label="Active">
              <label className="flex items-center gap-2 h-10">
                <input type="checkbox" checked={!!editor.data.is_active} onChange={(e) => setField("is_active", e.target.checked)}
                  className="rounded border-line text-admin focus:ring-admin" />
                <span className="text-sm">Show on site</span>
              </label>
            </Field>
            <Field label="Title" full>
              <input value={editor.data.title || ""} onChange={(e) => setField("title", e.target.value)} maxLength={200} className={inputCls} />
            </Field>
            <Field label="Advertisement image" full>
              <AdImageUpload value={editor.data.image_url || ""} onChange={(v) => setField("image_url", v)} />
            </Field>
            <Field label="Link URL" full>
              <input value={editor.data.link_url || ""} onChange={(e) => setField("link_url", e.target.value)} maxLength={500} className={inputCls} placeholder="https://…" />
            </Field>
            <Field label="Content / description" full>
              <textarea value={editor.data.content || ""} onChange={(e) => setField("content", e.target.value)} rows={3} className={inputCls} />
            </Field>
            <Field label="Start date">
              <DatePicker tone="admin" aria-label="Start date" value={editor.data.start_date || ""} max={editor.data.end_date || undefined} onChange={(e) => setField("start_date", e.target.value)} />
            </Field>
            <Field label="End date">
              <DatePicker tone="admin" aria-label="End date" value={editor.data.end_date || ""} min={editor.data.start_date || undefined} onChange={(e) => setField("end_date", e.target.value)} />
            </Field>
          </form>
        </Modal>
      )}
    </>
  );
}

function Field({ label, children, full }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="block text-xs font-semibold text-ink-secondary mb-1.5">{label}</label>
      {children}
    </div>
  );
}

/**
 * Advertisement image picker. Uploads the chosen file and stores the resulting
 * URL in `image_url`, replacing the old free-text URL box
 * (website_updates_feature_requirements.md #2). Pasting a URL is still
 * supported for images already hosted elsewhere.
 */
const MAX_AD_IMAGE_MB = 5;

function AdImageUpload({ value, onChange }) {
  const [uploading, setUploading] = useState(false);
  const toast = useUiStore((s) => s.showToast);

  const onSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_AD_IMAGE_MB * 1024 * 1024) {
      return toast(`Image must be under ${MAX_AD_IMAGE_MB}MB`, "warning");
    }
    setUploading(true);
    try {
      const res = await api.upload("/uploads/property-image", file, "image");
      onChange(res.url);
      toast("Image uploaded", "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Upload failed", "danger");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      {value ? (
        <div className="relative inline-block">
          <img src={value} alt="Advertisement preview" className="h-28 rounded-lg border border-line object-cover" />
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Remove image"
            className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      <label className="flex items-center justify-center gap-2 border-2 border-dashed border-line rounded-lg p-4 text-center text-sm text-ink-muted cursor-pointer hover:border-admin">
        <Upload className="w-4 h-4" />
        {uploading ? "Uploading…" : value ? "Replace image" : `Upload image (JPEG/PNG/WEBP, max ${MAX_AD_IMAGE_MB}MB)`}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onSelect} disabled={uploading} />
      </label>

      <input
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        maxLength={500}
        className={inputCls}
        placeholder="…or paste an image URL"
      />
    </div>
  );
}
