import { useEffect, useState } from "react";
import { Search, BadgeCheck, Ban, Plus, Pencil, Trash2, Phone } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { useAuth } from "../../hooks/useAuth";
import { useUiStore } from "../../store/useUiStore";
import { useDebounce } from "../../hooks/useDebounce";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import Modal from "../../components/common/Modal";
import Avatar from "../../components/common/Avatar";
import ServiceAreasPicker from "../../components/agent/ServiceAreasPicker";
import { serviceAreasPayload } from "../../lib/serviceAreas";
import { PageHeader, TableCard, Thead, Th, Tbody, Tr, Td, DataState } from "../../components/admin/ui";

const EMPTY_FORM = {
  email: "", phone: "", name: "", agencyName: "",
  specialization: "", bio: "", verified: false, suspended: false,
  areas: [], areaDistrictId: "", areaDistrict: null,
};

export default function AdminAgents() {
  const [rows, setRows] = useState(undefined);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(null);
  const [editor, setEditor] = useState(null); // { mode: "new" | "edit", data }
  const [saving, setSaving] = useState(false);
  const debounced = useDebounce(search, 300);
  const { has } = useAuth();
  const canManage = has("agents.manage");
  const toast = useUiStore((s) => s.showToast);

  const load = () => {
    setRows(undefined);
    setLoadError(false);
    const q = { limit: 100 };
    if (debounced) q.search = debounced;
    adminApi.agents(q).then((res) => setRows(res.data ?? []))
      .catch(() => setLoadError(true));
  };
  useEffect(load, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  const setFlags = async (a, flags, msg) => {
    setBusy(a.id);
    try {
      await adminApi.setAgentFlags(a.id, flags);
      setRows((s) => s.map((x) => (x.id === a.id ? { ...x, ...flags } : x)));
      toast(msg, "success");
    } catch (e) {
      toast(e.message || "Could not update channel partner", "danger");
    } finally {
      setBusy(null);
    }
  };

  const openNew = () => setEditor({ mode: "new", data: { ...EMPTY_FORM } });

  const openEdit = async (a) => {
    try {
      const full = await adminApi.getAgent(a.id);
      setEditor({ mode: "edit", data: { ...EMPTY_FORM, ...full } });
    } catch (e) {
      toast(e.message || "Failed to load channel partner", "danger");
    }
  };

  const remove = async (a) => {
    if (!confirm(`Delete channel partner "${a.name}"? This can't be undone.`)) return;
    setBusy(a.id);
    try {
      await adminApi.deleteAgent(a.id);
      setRows((s) => s.filter((x) => x.id !== a.id));
      toast("Channel partner deleted", "success");
    } catch (e) {
      toast(e.message || "Delete failed", "danger");
    } finally {
      setBusy(null);
    }
  };

  const setField = (k, v) => setEditor((prev) => ({ ...prev, data: { ...prev.data, [k]: v } }));

  const submit = async () => {
    setSaving(true);
    try {
      const { areas, areaDistrict } = editor.data;
      const payload = { ...editor.data };
      // UI-only / read-only keys never go to the API.
      ["areas", "areaDistrictId", "areaDistrict", "city", "district"].forEach((k) => delete payload[k]);
      if (editor.mode === "new") {
        if (!/^[6-9]\d{9}$/.test(payload.phone || "")) {
          toast("Enter a valid 10-digit mobile number", "danger");
          return;
        }
        // A district picked with no town added counts as the whole district.
        const toSave = areas?.length
          ? areas
          : areaDistrict ? [{ districtId: String(areaDistrict.id), cityId: "" }] : [];
        if (toSave.length) payload.serviceAreas = serviceAreasPayload(toSave);
      }
      // Prune blanks (backend treats missing as "don't change" on update).
      Object.keys(payload).forEach((k) => {
        if (payload[k] === "" || payload[k] === null || payload[k] === undefined) delete payload[k];
      });
      if (editor.mode === "new") {
        const created = await adminApi.createAgent(payload);
        toast(`Channel Partner ID #${created?.id ?? ""} created — they can sign in with ${payload.phone} + OTP`, "success");
      } else {
        await adminApi.updateAgent(editor.data.id, payload);
        toast("Channel partner updated", "success");
      }
      setEditor(null);
      load();
    } catch (e) {
      toast(e.message || "Save failed", "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Channel Partners"
        subtitle="Create, verify, suspend or remove channel partners"
        actions={canManage ? (
          <Button size="sm" onClick={openNew}><Plus className="w-4 h-4 mr-1" /> New Channel Partner</Button>
        ) : null}
      />

      <div className="relative flex-1 min-w-[220px] max-w-sm mb-4">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search channel partner or agency…"
          className="w-full pl-9 rounded-lg border-line focus:border-admin focus:ring-admin text-sm"
        />
      </div>

      <DataState rows={rows} empty={{ title: "No channel partners found" }} error={loadError} onRetry={load}>
        <TableCard>
          <Thead>
            <Th>ID</Th>
            <Th>Channel Partner</Th>
            <Th>Agency</Th>
            <Th>Listings</Th>
            <Th>Rating</Th>
            <Th>Flags</Th>
            {canManage && <Th className="text-right">Actions</Th>}
          </Thead>
          <Tbody>
            {rows?.map((a) => (
              <Tr key={a.id}>
                <Td className="text-xs font-bold text-ink-secondary tabular-nums">#{a.id}</Td>
                <Td>
                  <div className="flex items-center gap-2.5">
                    <Avatar src={a.avatar} alt={a.name} className="w-8 h-8" />
                    <div>
                      <div className="font-medium">{a.name}</div>
                      {a.phone ? (
                        <a href={`tel:${a.phone}`} className="inline-flex items-center gap-1 text-xs font-semibold text-admin hover:underline">
                          <Phone className="w-3 h-3" /> {a.phone}
                        </a>
                      ) : (
                        <div className="text-xs text-ink-secondary">{a.email || "—"}</div>
                      )}
                    </div>
                  </div>
                </Td>
                <Td className="text-ink-secondary">
                  {a.agencyName || "—"}
                  {a.specialization ? <div className="text-xs">{a.specialization}</div> : null}
                </Td>
                <Td>{a.listingsCount}</Td>
                <Td>{a.rating ? a.rating.toFixed(1) : "—"}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {a.verified && <Badge tone="info">Verified</Badge>}
                    {a.suspended && <Badge tone="danger">Suspended</Badge>}
                    {!a.verified && !a.suspended && <span className="text-xs text-ink-muted">—</span>}
                  </div>
                </Td>
                {canManage && (
                  <Td>
                    <div className="flex items-center justify-end gap-1">
                      <button
                        title={a.verified ? "Unverify" : "Verify"}
                        disabled={busy === a.id}
                        onClick={() => setFlags(a, { verified: !a.verified }, a.verified ? "Verification removed" : "Channel partner verified")}
                        className={`p-1.5 rounded-md hover:bg-emerald-50 disabled:opacity-40 ${a.verified ? "text-ink-muted" : "text-admin"}`}
                      >
                        <BadgeCheck className="w-4 h-4" />
                      </button>
                      <button
                        title={a.suspended ? "Reinstate" : "Suspend"}
                        disabled={busy === a.id}
                        onClick={() => setFlags(a, { suspended: !a.suspended }, a.suspended ? "Channel partner reinstated" : "Channel partner suspended")}
                        className={`p-1.5 rounded-md hover:bg-red-50 disabled:opacity-40 ${a.suspended ? "text-green-700" : "text-danger"}`}
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                      <button
                        title="Edit"
                        disabled={busy === a.id}
                        onClick={() => openEdit(a)}
                        className="p-1.5 rounded-md text-admin hover:bg-emerald-50 disabled:opacity-40"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        title="Delete"
                        disabled={busy === a.id}
                        onClick={() => remove(a)}
                        className="p-1.5 rounded-md text-danger hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </Td>
                )}
              </Tr>
            ))}
          </Tbody>
        </TableCard>
      </DataState>

      {editor && (
        <Modal
          open={!!editor}
          onClose={() => setEditor(null)}
          title={editor.mode === "new" ? "New Channel Partner" : "Edit Channel Partner"}
          size="lg"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditor(null)} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={submit} loading={saving}>
                {editor.mode === "new" ? "Create channel partner" : "Save changes"}
              </Button>
            </div>
          }
        >
          <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Name *">
              <input value={editor.data.name || ""} onChange={(e) => setField("name", e.target.value)} className={inputCls} required />
            </Field>
            <Field label="Agency name">
              <input value={editor.data.agencyName || ""} onChange={(e) => setField("agencyName", e.target.value)} className={inputCls} />
            </Field>
            <Field label={editor.mode === "new" ? "Mobile number *" : "Mobile number"}>
              <input
                value={editor.data.phone || ""}
                onChange={(e) => setField("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                className={inputCls}
                inputMode="numeric"
                placeholder="10-digit mobile"
                required={editor.mode === "new"}
              />
              {editor.mode === "new" && (
                <p className="mt-1 text-[11px] text-ink-muted">The partner signs in with this number + OTP. An existing account with this number is upgraded.</p>
              )}
            </Field>
            <Field label="Email">
              <input type="email" value={editor.data.email || ""} onChange={(e) => setField("email", e.target.value)} className={inputCls} />
            </Field>
            <Field label="Specialization">
              <input value={editor.data.specialization || ""} onChange={(e) => setField("specialization", e.target.value)} className={inputCls} placeholder="Residential, Commercial…" />
            </Field>
            {editor.mode === "new" ? (
              <Field label="Service areas" full>
                <ServiceAreasPicker
                  areas={editor.data.areas || []}
                  onChange={(areas) => setField("areas", areas)}
                  districtId={editor.data.areaDistrictId}
                  onDistrictChange={(id, district) => setEditor((prev) => ({ ...prev, data: { ...prev.data, areaDistrictId: id, areaDistrict: district } }))}
                />
              </Field>
            ) : (
              <Field label="Area">
                <div className="text-sm text-ink-secondary py-2">{[editor.data.city, editor.data.district].filter(Boolean).join(", ") || "—"}</div>
              </Field>
            )}
            <Field label="Bio" full>
              <textarea value={editor.data.bio || ""} onChange={(e) => setField("bio", e.target.value)} rows={3} className={inputCls} />
            </Field>
            <Field label="Flags" full>
              <div className="flex items-center gap-5">
                <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                  <input type="checkbox" checked={!!editor.data.verified} onChange={(e) => setField("verified", e.target.checked)}
                    className="rounded border-line text-admin focus:ring-admin" />
                  Verified
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                  <input type="checkbox" checked={!!editor.data.suspended} onChange={(e) => setField("suspended", e.target.checked)}
                    className="rounded border-line text-danger focus:ring-danger" />
                  Suspended
                </label>
              </div>
            </Field>
          </form>
        </Modal>
      )}
    </>
  );
}

const inputCls = "w-full rounded-lg border-line focus:border-admin focus:ring-admin text-sm";

function Field({ label, children, full }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="block text-xs font-semibold text-ink-secondary mb-1.5">{label}</label>
      {children}
    </div>
  );
}
