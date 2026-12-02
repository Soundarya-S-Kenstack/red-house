import { useEffect, useMemo, useState } from "react";
import * as LucideIcons from "lucide-react";
import { MapPin, Layers, Tag, Plus, Trash2, Eye, EyeOff, Pencil, ChevronRight } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { useUiStore } from "../../store/useUiStore";
import { PageHeader, TableCard, Thead, Th, Tbody, Tr, Td, DataState } from "../../components/admin/ui";
import Button from "../../components/common/Button";
import Badge from "../../components/common/Badge";
import Modal from "../../components/common/Modal";
import Input from "../../components/common/Input";
import Dropdown from "../../components/common/Dropdown";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import BilingualNameDialog from "../../components/admin/BilingualNameDialog";
import { NameCell, AddBilingualRow } from "../../components/admin/BilingualRow";

const TABS = [
  { key: "locations", label: "Locations", icon: MapPin },
  { key: "amenities", label: "Amenities", icon: Layers },
  { key: "types", label: "Types & Categories", icon: Tag },
];

export default function AdminMaster() {
  const [tab, setTab] = useState("locations");

  return (
    <>
      <PageHeader title="Master Data" subtitle="Locations, amenities, property types and categories used across the platform" />

      <div className="flex flex-wrap gap-2 mb-6 border-b border-line">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                active ? "border-admin text-admin" : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "locations" && <LocationsTab />}
      {tab === "amenities" && <AmenitiesTab />}
      {tab === "types" && <TypesTab />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Shared dialog state                                                 */
/* ------------------------------------------------------------------ */

/**
 * Every destructive/rename action on this page runs through a custom modal
 * rather than window.confirm()/prompt(): the native dialogs can't show Tamil
 * text in a styled field, can't collect two values at once, and are blocked
 * entirely inside some in-app browsers — which silently turned delete into a
 * no-op. `useDialogs` centralises the two dialog slots each section needs.
 */
function useDialogs() {
  const [confirmState, setConfirmState] = useState(null); // { message, onConfirm, ... }
  const [editState, setEditState] = useState(null); // { title, name, nameTa, onSubmit }

  const askDelete = (message, onConfirm, extra = {}) =>
    setConfirmState({ message, onConfirm, ...extra });

  const askEdit = (config) => setEditState(config);

  const dialogs = (
    <>
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || "Delete this entry?"}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel || "Delete"}
        onConfirm={async () => {
          const ok = await confirmState?.onConfirm?.();
          if (ok !== false) setConfirmState(null);
        }}
        onClose={() => setConfirmState(null)}
      />
      <BilingualNameDialog
        open={Boolean(editState)}
        title={editState?.title || "Edit"}
        initialName={editState?.name || ""}
        initialNameTa={editState?.nameTa || ""}
        submitLabel={editState?.submitLabel || "Save"}
        onSubmit={async (values) => {
          const ok = await editState?.onSubmit?.(values);
          if (ok !== false) setEditState(null);
        }}
        onClose={() => setEditState(null)}
      />
    </>
  );

  return { askDelete, askEdit, dialogs };
}

/* ------------------------------------------------------------------ */
/* Locations                                                           */
/* ------------------------------------------------------------------ */

function LocationsTab() {
  const toast = useUiStore((s) => s.showToast);
  const { askDelete, askEdit, dialogs } = useDialogs();
  const [districts, setDistricts] = useState(undefined);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [cities, setCities] = useState({});
  const [areas, setAreas] = useState({});
  const [openCity, setOpenCity] = useState(null);

  const load = () => {
    setError(false);
    setDistricts(undefined);
    adminApi.adminDistricts().then(setDistricts).catch(() => setError(true));
  };

  useEffect(() => {
    adminApi.adminDistricts().then(setDistricts).catch(() => setError(true));
  }, []);

  const refreshCities = async (districtId) => {
    const rows = await adminApi.cities(districtId);
    setCities((c) => ({ ...c, [districtId]: rows }));
  };

  const refreshAreas = async (cityId) => {
    const rows = await adminApi.areas(cityId);
    setAreas((a) => ({ ...a, [cityId]: rows }));
  };

  const toggleExpand = async (d) => {
    if (expanded === d.id) {
      setExpanded(null);
      return;
    }
    setExpanded(d.id);
    if (!cities[d.id]) {
      try {
        await refreshCities(d.id);
      } catch {
        toast("Couldn't load cities", "danger");
      }
    }
  };

  const toggleCity = async (cityId) => {
    if (openCity === cityId) {
      setOpenCity(null);
      return;
    }
    setOpenCity(cityId);
    if (!areas[cityId]) {
      try {
        await refreshAreas(cityId);
      } catch {
        toast("Couldn't load areas", "danger");
      }
    }
  };

  // Duplicate district and city names are permitted by design (see
  // schema_v17) — Tamil Nadu genuinely repeats place names, so the admin is
  // the one who decides what is legitimate.
  const addDistrict = async ({ name, nameTa }) => {
    try {
      await adminApi.createDistrict(name, nameTa);
      toast("District added", "success");
      load();
      return true;
    } catch (err) {
      toast(err.message || "Couldn't add district", "danger");
      return false;
    }
  };

  const addCity = async (districtId, { name, nameTa }) => {
    try {
      await adminApi.createCity(districtId, name, nameTa);
      await refreshCities(districtId);
      toast("City added", "success");
      return true;
    } catch (err) {
      toast(err.message || "Couldn't add city", "danger");
      return false;
    }
  };

  const addArea = async (cityId, { name, nameTa }) => {
    try {
      await adminApi.createArea(cityId, name, nameTa);
      await refreshAreas(cityId);
      toast("Area added", "success");
      return true;
    } catch (err) {
      toast(err.message || "Couldn't add area", "danger");
      return false;
    }
  };

  const editLocation = (table, row, after) =>
    askEdit({
      title: `Edit ${table.slice(0, -1)}`,
      name: row.name,
      nameTa: row.name_ta,
      onSubmit: async ({ name, nameTa }) => {
        try {
          await adminApi.updateLocation(table, row.id, { name, nameTa });
          toast("Saved", "success");
          await after();
          return true;
        } catch (err) {
          toast(err.message || "Couldn't save", "danger");
          return false;
        }
      },
    });

  const removeLocation = (table, row, after) =>
    askDelete(
      `Delete "${row.name}"? This cannot be undone.`,
      async () => {
        try {
          await adminApi.deleteLocation(table, row.id);
          toast("Deleted", "success");
          await after();
        } catch (err) {
          toast(err.message || "Couldn't delete", "danger");
          return false;
        }
      },
      { title: `Delete ${table.slice(0, -1)}?` }
    );

  const toggleVisibility = async (d) => {
    try {
      await adminApi.toggleDistrictVisibility(d.id, !d.is_visible);
      setDistricts((rows) => rows.map((r) => (r.id === d.id ? { ...r, is_visible: r.is_visible ? 0 : 1 } : r)));
    } catch (err) {
      toast(err.message || "Couldn't update visibility", "danger");
    }
  };

  return (
    <div className="space-y-5">
      <div className="card p-4">
        <p className="text-sm font-semibold text-ink mb-1">Add district</p>
        <p className="text-xs text-ink-muted mb-3">
          Enter the English and Tamil names. Duplicate names are allowed — several Tamil Nadu places share a name.
        </p>
        <AddBilingualRow
          onAdd={addDistrict}
          namePlaceholder="District (e.g. Thanjavur)"
          nameTaPlaceholder="மாவட்டம் (e.g. தஞ்சாவூர்)"
          submitLabel="Add district"
        />
      </div>

      <DataState rows={districts} error={error} onRetry={load} empty={{ title: "No districts yet" }}>
        <div className="space-y-3">
          {districts?.map((d) => (
            <div key={d.id} className="card overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3">
                <button onClick={() => toggleExpand(d)} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                  <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${expanded === d.id ? "rotate-90" : ""}`} />
                  <NameCell name={d.name} nameTa={d.name_ta} className="font-semibold" />
                  {!d.is_visible && <Badge tone="neutral">Hidden</Badge>}
                </button>
                <button
                  onClick={() => toggleVisibility(d)}
                  title={d.is_visible ? "Hide from search" : "Show in search"}
                  className="p-2 rounded-lg hover:bg-surface-muted text-ink-secondary"
                >
                  {d.is_visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => editLocation("districts", d, async () => load())}
                  title="Edit names"
                  className="p-2 rounded-lg hover:bg-surface-muted text-ink-secondary hover:text-admin"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => removeLocation("districts", d, async () => load())}
                  title="Delete district"
                  className="p-2 rounded-lg hover:bg-red-50 text-danger"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {expanded === d.id && (
                <div className="border-t border-line bg-surface-muted/50 px-4 py-3 space-y-2">
                  {(cities[d.id] || []).map((c) => (
                    <div key={c.id} className="rounded-lg bg-white border border-line">
                      <div className="flex items-center gap-2 p-2.5">
                        <button onClick={() => toggleCity(c.id)} className="flex items-center gap-1.5 flex-1 min-w-0 text-left">
                          <ChevronRight
                            className={`w-3.5 h-3.5 shrink-0 text-ink-muted transition-transform ${openCity === c.id ? "rotate-90" : ""}`}
                          />
                          <NameCell name={c.name} nameTa={c.name_ta} className="text-sm font-medium" />
                        </button>
                        <button
                          onClick={() => editLocation("cities", c, () => refreshCities(d.id))}
                          title="Edit names"
                          className="p-1.5 rounded hover:bg-surface-muted text-ink-muted hover:text-admin"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => removeLocation("cities", c, () => refreshCities(d.id))}
                          title="Delete city"
                          className="p-1.5 rounded hover:bg-red-50 text-danger"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {openCity === c.id && (
                        <div className="border-t border-line px-3 py-2 space-y-1.5">
                          {(areas[c.id] || []).map((a) => (
                            <div key={a.id} className="flex items-center gap-2 text-sm">
                              <NameCell name={a.name} nameTa={a.name_ta} className="flex-1 text-ink-secondary" />
                              <button
                                onClick={() => editLocation("areas", a, () => refreshAreas(c.id))}
                                title="Edit names"
                                className="p-1 rounded hover:bg-surface-muted text-ink-muted hover:text-admin"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => removeLocation("areas", a, () => refreshAreas(c.id))}
                                title="Delete area"
                                className="p-1 rounded hover:bg-red-50 text-danger"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                          {!areas[c.id]?.length && <p className="text-xs text-ink-muted">No areas yet</p>}
                          <AddBilingualRow
                            size="xs"
                            className="pt-1"
                            onAdd={(v) => addArea(c.id, v)}
                            namePlaceholder="Area"
                            nameTaPlaceholder="பகுதி"
                          />
                        </div>
                      )}
                    </div>
                  ))}

                  <AddBilingualRow
                    className="pt-1"
                    onAdd={(v) => addCity(d.id, v)}
                    namePlaceholder="City"
                    nameTaPlaceholder="நகரம்"
                    submitLabel="Add city"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </DataState>

      {dialogs}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Amenities                                                           */
/* ------------------------------------------------------------------ */

const GROUP_LABELS = { society: "Society", furniture: "Furniture", general: "General" };

function AmenitiesTab() {
  const toast = useUiStore((s) => s.showToast);
  const { askDelete, dialogs } = useDialogs();
  const [amenities, setAmenities] = useState(undefined);
  const [error, setError] = useState(false);
  const [modal, setModal] = useState(null); // { mode: 'create'|'edit', data }

  const load = () => {
    setError(false);
    setAmenities(undefined);
    adminApi.amenities().then(setAmenities).catch(() => setError(true));
  };

  useEffect(() => {
    adminApi.amenities().then(setAmenities).catch(() => setError(true));
  }, []);

  const grouped = useMemo(() => {
    const buckets = {};
    for (const a of amenities || []) {
      const g = a.group_name || "general";
      (buckets[g] ||= []).push(a);
    }
    return buckets;
  }, [amenities]);

  const remove = (a) =>
    askDelete(
      `Delete "${a.label}"? Listings already using this amenity will lose it.`,
      async () => {
        try {
          await adminApi.deleteAmenity(a.id);
          toast("Amenity deleted", "success");
          load();
        } catch (err) {
          toast(err.message || "Couldn't delete amenity", "danger");
          return false;
        }
      },
      { title: "Delete amenity?" }
    );

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setModal({ mode: "create", data: {} })}>
          Add amenity
        </Button>
      </div>

      <DataState rows={amenities} error={error} onRetry={load} empty={{ title: "No amenities yet" }}>
        <div className="space-y-6">
          {Object.entries(grouped).map(([group, rows]) => (
            <div key={group}>
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">{GROUP_LABELS[group] || group}</p>
              <TableCard>
                <Thead>
                  <Th>Icon</Th>
                  <Th>English</Th>
                  <Th>Tamil</Th>
                  <Th>Code</Th>
                  <Th className="text-right">Actions</Th>
                </Thead>
                <Tbody>
                  {rows.map((a) => {
                    const Icon = LucideIcons[a.icon] || LucideIcons.Check;
                    return (
                      <Tr key={a.id}>
                        <Td><Icon className="w-4 h-4 text-admin" /></Td>
                        <Td className="font-medium">{a.label}</Td>
                        <Td className="text-ink-secondary" lang="ta">{a.label_ta || <span className="text-ink-muted">—</span>}</Td>
                        <Td className="text-ink-muted">{a.code}</Td>
                        <Td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button onClick={() => setModal({ mode: "edit", data: a })} className="p-1.5 rounded hover:bg-surface-muted text-ink-secondary" title="Edit">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={() => remove(a)} className="p-1.5 rounded hover:bg-red-50 text-danger" title="Delete">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
                </Tbody>
              </TableCard>
            </div>
          ))}
        </div>
      </DataState>

      {modal && (
        <AmenityModal
          mode={modal.mode}
          data={modal.data}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); load(); }}
        />
      )}
      {dialogs}
    </div>
  );
}

function AmenityModal({ mode, data, onClose, onSaved }) {
  const toast = useUiStore((s) => s.showToast);
  const [form, setForm] = useState({
    code: data.code || "",
    label: data.label || "",
    labelTa: data.label_ta || "",
    icon: data.icon || "",
    groupName: data.group_name || "general",
  });
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (mode === "create") {
        await adminApi.createAmenity(form);
        toast("Amenity added", "success");
      } else {
        await adminApi.updateAmenity(data.id, form);
        toast("Amenity updated", "success");
      }
      onSaved();
    } catch (err) {
      toast(err.message || "Couldn't save amenity", "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={mode === "create" ? "Add amenity" : "Edit amenity"}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="English label" value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} required maxLength={100} />
          <Input
            label="Tamil label"
            value={form.labelTa}
            onChange={(e) => setForm((f) => ({ ...f, labelTa: e.target.value }))}
            maxLength={150}
            lang="ta"
            placeholder="e.g. நீச்சல் குளம்"
          />
        </div>
        <Input
          label="Code"
          value={form.code}
          onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
          hint="Lowercase, used internally (e.g. swimming_pool)"
          required={mode === "create"}
          maxLength={60}
        />
        <Input
          label="Icon"
          value={form.icon}
          onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
          hint="A lucide-react icon name, e.g. Waves"
          maxLength={60}
        />
        <div>
          <label className="block text-sm font-medium text-ink mb-1">Group</label>
          <Dropdown
            value={form.groupName}
            onChange={(e) => setForm((f) => ({ ...f, groupName: e.target.value }))}
            tone="admin"
            aria-label="Group"
            options={[
              { value: "society", label: "Society" },
              { value: "furniture", label: "Furniture" },
              { value: "general", label: "General" },
            ]}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Types & Categories                                                   */
/* ------------------------------------------------------------------ */

const CATEGORY_TYPES = [
  { key: "product", label: "Product Categories" },
  { key: "service", label: "Service Categories" },
  { key: "project", label: "Project Categories" },
];

const LOOKUP_TABLES = [
  { key: "project_types", label: "Project Types" },
  { key: "property_facing", label: "Property Facing" },
  { key: "area_units", label: "Area Units" },
  { key: "price_units", label: "Price Units" },
  { key: "product_units", label: "Product Units" },
];

function TypesTab() {
  return (
    <div className="space-y-8">
      <PropertyTypesSection />
      {CATEGORY_TYPES.map((c) => (
        <CategorySection key={c.key} type={c.key} label={c.label} />
      ))}
      {LOOKUP_TABLES.map((t) => (
        <LookupSection key={t.key} table={t.key} label={t.label} />
      ))}
    </div>
  );
}

function SectionShell({ title, hint, action, children }) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          {hint && <p className="text-xs text-ink-muted mt-0.5">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

/**
 * One row in a types/categories list: the bilingual name, an expander for its
 * sub-categories, and edit/delete buttons. Shared by the property-type columns
 * and the product/service/project category lists so both behave identically.
 */
function TypeRow({ row, expanded, onToggle, onEdit, onDelete, dense = false }) {
  return (
    <div className="group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-muted">
      <button onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
        <ChevronRight
          className={`shrink-0 text-ink-muted transition-transform ${dense ? "w-3 h-3" : "w-3.5 h-3.5"} ${expanded ? "rotate-90" : ""}`}
        />
        <NameCell name={row.name} nameTa={row.name_ta} className={dense ? "text-xs" : "text-sm"} />
      </button>
      <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
        <button onClick={onEdit} title="Edit names" className="rounded p-1 text-ink-muted hover:bg-white hover:text-admin">
          <Pencil className={dense ? "w-3 h-3" : "w-3.5 h-3.5"} />
        </button>
        <button onClick={onDelete} title="Delete" className="rounded p-1 text-ink-muted hover:bg-red-50 hover:text-danger">
          <Trash2 className={dense ? "w-3 h-3" : "w-3.5 h-3.5"} />
        </button>
      </div>
    </div>
  );
}

/** Sub-category list shown under an expanded type/category row. */
function SubList({ rows, onEdit, onDelete, onAdd, addLabels }) {
  return (
    <div className="ml-4 space-y-0.5 border-l-2 border-line pl-2 pb-2">
      {rows?.map((sc) => (
        <div key={sc.id} className="group flex items-center gap-1 rounded px-1.5 py-1 hover:bg-white">
          <NameCell name={sc.name} nameTa={sc.name_ta} className="flex-1 text-xs" />
          <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
            <button onClick={() => onEdit(sc)} title="Edit names" className="rounded p-0.5 text-ink-muted hover:text-admin">
              <Pencil className="w-3 h-3" />
            </button>
            <button onClick={() => onDelete(sc)} title="Delete" className="rounded p-0.5 text-ink-muted hover:text-danger">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      ))}
      {!rows?.length && <p className="px-1.5 py-1 text-xs text-ink-muted">No sub-categories yet</p>}
      <AddBilingualRow
        size="xs"
        className="pt-1"
        onAdd={onAdd}
        namePlaceholder={addLabels?.[0] || "Sub-category"}
        nameTaPlaceholder={addLabels?.[1] || "தமிழ்"}
      />
    </div>
  );
}

function PropertyTypesSection() {
  const toast = useUiStore((s) => s.showToast);
  const { askDelete, askEdit, dialogs } = useDialogs();
  const [grouped, setGrouped] = useState(undefined);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [subcats, setSubcats] = useState({}); // { [typeId]: rows[] }

  const load = () => {
    setError(false);
    setGrouped(undefined);
    adminApi.propertyTypes().then(setGrouped).catch(() => setError(true));
  };

  useEffect(() => {
    adminApi.propertyTypes().then(setGrouped).catch(() => setError(true));
  }, []);

  const loadSubcats = (typeId) =>
    adminApi
      .propertyTypes({ parentId: typeId })
      .then((rows) => setSubcats((s) => ({ ...s, [typeId]: rows })))
      .catch(() => {});

  const toggleExpand = (typeId) => {
    if (expanded === typeId) { setExpanded(null); return; }
    setExpanded(typeId);
    if (!subcats[typeId]) loadSubcats(typeId);
  };

  const add = async (category, { name, nameTa }) => {
    try {
      await adminApi.createPropertyType({ category, name, nameTa });
      toast("Property type added", "success");
      load();
      return true;
    } catch (err) {
      toast(err.message || "Couldn't add property type", "danger");
      return false;
    }
  };

  const addSub = async (category, typeId, { name, nameTa }) => {
    try {
      await adminApi.createPropertyType({ category, name, nameTa, parentId: typeId });
      toast("Sub-category added", "success");
      loadSubcats(typeId);
      return true;
    } catch (err) {
      toast(err.message || "Couldn't add sub-category", "danger");
      return false;
    }
  };

  const edit = (row, after) =>
    askEdit({
      title: "Edit property type",
      name: row.name,
      nameTa: row.name_ta,
      onSubmit: async ({ name, nameTa }) => {
        try {
          await adminApi.updatePropertyType(row.id, { name, nameTa });
          toast("Saved", "success");
          await after();
          return true;
        } catch (err) {
          toast(err.message || "Couldn't save", "danger");
          return false;
        }
      },
    });

  const remove = (row, after) =>
    askDelete(
      `Delete "${row.name}"? Any sub-categories under it are removed too.`,
      async () => {
        try {
          await adminApi.deletePropertyType(row.id);
          toast("Deleted", "success");
          await after();
        } catch (err) {
          toast(err.message || "Couldn't delete", "danger");
          return false;
        }
      },
      { title: "Delete property type?" }
    );

  return (
    <SectionShell
      title="Property Types"
      hint="English and Tamil names are stored separately — enter both so each language renders on its own."
    >
      <DataState rows={grouped ? Object.values(grouped).flat() : grouped} error={error} onRetry={load} empty={{ title: "No property types yet" }}>
        <div className="grid gap-4 md:grid-cols-3">
          {["residential", "commercial", "plot"].map((category) => (
            <div key={category} className="card flex flex-col p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted capitalize">{category}</p>
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                  {(grouped?.[category] || []).length}
                </span>
              </div>

              <div className="grow space-y-0.5">
                {(grouped?.[category] || []).map((t) => (
                  <div key={t.id}>
                    <TypeRow
                      row={t}
                      expanded={expanded === t.id}
                      onToggle={() => toggleExpand(t.id)}
                      onEdit={() => edit(t, async () => load())}
                      onDelete={() => remove(t, async () => load())}
                    />
                    {expanded === t.id && (
                      <SubList
                        rows={subcats[t.id]}
                        onEdit={(sc) => edit(sc, () => loadSubcats(t.id))}
                        onDelete={(sc) => remove(sc, () => loadSubcats(t.id))}
                        onAdd={(v) => addSub(category, t.id, v)}
                      />
                    )}
                  </div>
                ))}
                {!(grouped?.[category] || []).length && (
                  <p className="px-2 py-1.5 text-xs text-ink-muted">Nothing here yet</p>
                )}
              </div>

              <div className="mt-3 border-t border-line pt-3">
                <AddBilingualRow
                  size="xs"
                  onAdd={(v) => add(category, v)}
                  namePlaceholder="New type"
                  nameTaPlaceholder="தமிழ் பெயர்"
                />
              </div>
            </div>
          ))}
        </div>
      </DataState>

      {dialogs}
    </SectionShell>
  );
}

function CategorySection({ type, label }) {
  const toast = useUiStore((s) => s.showToast);
  const { askDelete, askEdit, dialogs } = useDialogs();
  const [rows, setRows] = useState(undefined);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [subcats, setSubcats] = useState({}); // { [categoryId]: rows[] }

  const fetchByType = {
    product: adminApi.productCategories,
    service: adminApi.serviceCategories,
    project: adminApi.projectCategories,
  }[type];

  const load = () => {
    setError(false);
    setRows(undefined);
    fetchByType().then(setRows).catch(() => setError(true));
  };

  useEffect(() => {
    fetchByType().then(setRows).catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const loadSubcats = (categoryId) =>
    fetchByType(categoryId)
      .then((r) => setSubcats((s) => ({ ...s, [categoryId]: r })))
      .catch(() => {});

  const toggleExpand = (categoryId) => {
    if (expanded === categoryId) { setExpanded(null); return; }
    setExpanded(categoryId);
    if (!subcats[categoryId]) loadSubcats(categoryId);
  };

  const add = async ({ name, nameTa }, parentId) => {
    try {
      await adminApi.createCategory(type, { name, nameTa, parentId });
      toast(parentId ? "Sub-category added" : "Category added", "success");
      if (parentId) await loadSubcats(parentId);
      else load();
      return true;
    } catch (err) {
      toast(err.message || "Couldn't add", "danger");
      return false;
    }
  };

  const edit = (row, after) =>
    askEdit({
      title: `Edit ${label.toLowerCase().replace(" categories", " category")}`,
      name: row.name,
      nameTa: row.name_ta,
      onSubmit: async ({ name, nameTa }) => {
        try {
          await adminApi.updateCategory(type, row.id, { name, nameTa });
          toast("Saved", "success");
          await after();
          return true;
        } catch (err) {
          toast(err.message || "Couldn't save", "danger");
          return false;
        }
      },
    });

  const remove = (row, after) =>
    askDelete(
      `Delete "${row.name}"?`,
      async () => {
        try {
          await adminApi.deleteCategory(type, row.id);
          toast("Deleted", "success");
          await after();
        } catch (err) {
          toast(err.message || "Couldn't delete", "danger");
          return false;
        }
      },
      { title: "Delete category?" }
    );

  return (
    <SectionShell title={label}>
      <div className="card p-4">
        <DataState rows={rows} error={error} onRetry={load} empty={{ title: "None yet" }}>
          <div className="space-y-0.5">
            {rows?.map((r) => (
              <div key={r.id}>
                <TypeRow
                  row={r}
                  expanded={expanded === r.id}
                  onToggle={() => toggleExpand(r.id)}
                  onEdit={() => edit(r, async () => load())}
                  onDelete={() => remove(r, async () => load())}
                />
                {expanded === r.id && (
                  <SubList
                    rows={subcats[r.id]}
                    onEdit={(sc) => edit(sc, () => loadSubcats(r.id))}
                    onDelete={(sc) => remove(sc, () => loadSubcats(r.id))}
                    onAdd={(v) => add(v, r.id)}
                  />
                )}
              </div>
            ))}
          </div>
        </DataState>
        <div className="mt-3 border-t border-line pt-3">
          <AddBilingualRow
            onAdd={(v) => add(v)}
            namePlaceholder={`New ${label.toLowerCase().replace(" categories", " category")}`}
            nameTaPlaceholder="தமிழ் பெயர்"
          />
        </div>
      </div>

      {dialogs}
    </SectionShell>
  );
}

function LookupSection({ table, label }) {
  const toast = useUiStore((s) => s.showToast);
  const { askDelete, askEdit, dialogs } = useDialogs();
  const [rows, setRows] = useState(undefined);
  const [error, setError] = useState(false);

  const fetchByTable = {
    project_types: adminApi.projectTypes,
    property_facing: adminApi.propertyFacing,
    area_units: adminApi.areaUnits,
    price_units: adminApi.priceUnits,
    product_units: adminApi.productUnits,
  }[table];

  const load = () => {
    setError(false);
    setRows(undefined);
    fetchByTable().then(setRows).catch(() => setError(true));
  };

  useEffect(() => {
    fetchByTable().then(setRows).catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);

  const add = async ({ name, nameTa }) => {
    try {
      await adminApi.createLookup(table, { name, nameTa });
      toast("Added", "success");
      load();
      return true;
    } catch (err) {
      toast(err.message || "Couldn't add", "danger");
      return false;
    }
  };

  const edit = (row) =>
    askEdit({
      title: `Edit ${label.toLowerCase()}`,
      name: row.name,
      nameTa: row.name_ta,
      onSubmit: async ({ name, nameTa }) => {
        try {
          await adminApi.updateLookup(table, row.id, { name, nameTa });
          toast("Saved", "success");
          load();
          return true;
        } catch (err) {
          toast(err.message || "Couldn't save", "danger");
          return false;
        }
      },
    });

  const remove = (row) =>
    askDelete(
      `Delete "${row.name}"?`,
      async () => {
        try {
          await adminApi.deleteLookup(table, row.id);
          toast("Deleted", "success");
          load();
        } catch (err) {
          toast(err.message || "Couldn't delete", "danger");
          return false;
        }
      },
      { title: `Delete ${label.toLowerCase()}?` }
    );

  return (
    <SectionShell title={label}>
      <div className="card p-4">
        <DataState rows={rows} error={error} onRetry={load} empty={{ title: "None yet" }}>
          <div className="flex flex-wrap gap-2">
            {rows?.map((r) => (
              <span
                key={r.id}
                className="group inline-flex items-center gap-2 rounded-lg border border-line bg-surface-muted px-2.5 py-1.5 text-sm"
              >
                <NameCell name={r.name} nameTa={r.name_ta} />
                <span className="flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                  <button onClick={() => edit(r)} title="Edit names" className="text-ink-muted hover:text-admin">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => remove(r)} title="Delete" className="text-ink-muted hover:text-danger">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              </span>
            ))}
          </div>
        </DataState>
        <div className="mt-3 border-t border-line pt-3">
          <AddBilingualRow
            onAdd={add}
            namePlaceholder={`New ${label.toLowerCase()}`}
            nameTaPlaceholder="தமிழ் பெயர்"
          />
        </div>
      </div>

      {dialogs}
    </SectionShell>
  );
}
