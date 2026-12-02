import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Check, X, Star, Trash2, ExternalLink, Search, Pencil, Plus, Phone, MessageCircle } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { useAuth } from "../../hooks/useAuth";
import { useUiStore } from "../../store/useUiStore";
import { listingKindLabel, relativeDate } from "../../lib/format";
import Modal from "../../components/common/Modal";
import Button from "../../components/common/Button";
import { PageHeader, StatusBadge, TableCard, Thead, Th, Tbody, Tr, Td, DataState, Select } from "../../components/admin/ui";
import ListingFormModal from "../../components/admin/ListingFormModal";

const KIND_OPTIONS = [
  { value: "", label: "All types" },
  { value: "property", label: "Properties" },
  { value: "project", label: "Projects" },
  { value: "pg", label: "PG / Hostels" },
  { value: "jv", label: "Joint Ventures" },
  { value: "product", label: "Products" },
  { value: "service", label: "Services" },
];
const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "rejected", label: "Unpublished" },
  { value: "expired", label: "Expired" },
];

function detailPath(row) {
  if (row.kind === "product") return `/product/${row.slug}`;
  if (row.kind === "service") return `/service/${row.slug}`;
  return `/property/${row.slug}`;
}

const KIND_META = {
  property: { title: "Properties", subtitle: "Manage every property listing across the platform." },
  project:  { title: "Projects",   subtitle: "Manage every project listing across the platform." },
  product:  { title: "Products",   subtitle: "Manage every product listing across the platform." },
  service:  { title: "Services",   subtitle: "Manage every service listing across the platform." },
  pg:       { title: "PG / Hostels", subtitle: "Manage every PG / hostel listing across the platform.", postTo: "/post-pg", postLabel: "New PG / Hostel" },
  jv:       { title: "Joint Ventures", subtitle: "Manage every joint venture listing across the platform.", postTo: "/post-jv", postLabel: "New Joint Venture" },
};

// PG / Hostel and Joint Venture are property sub-types: the API filters them
// as kind=property plus listingType.
const PROPERTY_SUBTYPES = ["pg", "jv"];

export default function AdminListings({ lockedKind = null }) {
  const [params, setParams] = useSearchParams();
  const kind = lockedKind || params.get("kind") || "";
  const status = params.get("status") || "";

  const [rows, setRows] = useState(undefined);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState(params.get("q") || "");
  const [busy, setBusy] = useState(null); // `${kind}-${id}`
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState("");

  // Keep the search box in sync when arriving via the global topbar search.
  useEffect(() => { setSearch(params.get("q") || ""); }, [params]);

  const { has } = useAuth();
  const toast = useUiStore((s) => s.showToast);

  const load = useCallback(() => {
    setRows(undefined);
    setLoadError(false);
    const q = {};
    if (PROPERTY_SUBTYPES.includes(kind)) {
      q.kind = "property";
      q.listingType = kind;
    } else if (kind) q.kind = kind;
    if (status) q.status = status;
    q.limit = 100;
    adminApi.listings(q).then((res) => setRows(res.data ?? []))
      .catch(() => setLoadError(true));
  }, [kind, status]);

  useEffect(load, [load]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
  };

  // Client-side search over the loaded page (title / owner).
  const visibleRows = useMemo(() => {
    if (rows === undefined) return undefined;
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (r) =>
        r.title?.toLowerCase().includes(term) ||
        r.ownerName?.toLowerCase().includes(term) ||
        String(r.ownerPhone || "").includes(term)
    );
  }, [rows, search]);

  const rowKey = (r) => `${r.kind}-${r.id}`;

  const runAction = async (r, fn, successMsg, mutate) => {
    setBusy(rowKey(r));
    try {
      await fn();
      toast(successMsg, "success");
      mutate();
    } catch (e) {
      toast(e.message || "Action failed", "danger");
    } finally {
      setBusy(null);
    }
  };

  // Listings publish immediately, so this is no longer an approval step — it
  // is the way back for something an admin unpublished.
  const republish = (r) =>
    runAction(r, () => adminApi.approve(r.kind, r.id), "Listing republished",
      () => setRows((s) => s.map((x) => (rowKey(x) === rowKey(r) ? { ...x, status: "active" } : x))));

  const doReject = () => {
    const r = rejecting;
    runAction(r, () => adminApi.reject(r.kind, r.id, reason.trim() || null), "Listing unpublished",
      () => setRows((s) => s.map((x) => (rowKey(x) === rowKey(r) ? { ...x, status: "rejected" } : x))));
    setRejecting(null);
    setReason("");
  };

  const toggleFeature = (r) =>
    runAction(r, () => adminApi.feature(r.kind, r.id, !r.featured), "Updated",
      () => setRows((s) => s.map((x) => (rowKey(x) === rowKey(r) ? { ...x, featured: !x.featured } : x))));

  const remove = (r) => {
    if (!confirm(`Delete this ${r.kind} "${r.title}"? This can’t be undone.`)) return;
    runAction(r, () => adminApi.deleteListing(r.kind, r.id), "Listing deleted",
      () => setRows((s) => s.filter((x) => rowKey(x) !== rowKey(r))));
  };

  // Editor modal state — { kind, existing? }. When lockedKind is present, use
  // that; otherwise the "New" button requires a specific kind so it's disabled.
  const [editor, setEditor] = useState(null);
  const openNew = () => setEditor({ kind: lockedKind, existing: null });
  const openEdit = async (r) => {
    // Fetch the detail row (public GET by slug) so all editable fields are
    // pre-filled with real values instead of the trimmed moderation payload.
    try {
      const full = await adminApi.getListing(r.kind, r.slug);
      setEditor({ kind: r.kind, existing: { ...full, id: r.id } });
    } catch (e) {
      toast(e.message || "Failed to load listing", "danger");
    }
  };

  return (
    <>
      <PageHeader
        title={lockedKind ? KIND_META[lockedKind]?.title || "Listings" : "Listings"}
        subtitle={lockedKind
          ? KIND_META[lockedKind]?.subtitle
          : "Feature, unpublish or remove any listing across the platform"}
        actions={lockedKind && has("listings.approve") ? (
          <div className="flex items-center gap-2">
            {KIND_META[lockedKind]?.postTo ? (
              <Link to={KIND_META[lockedKind].postTo} className="btn-primary btn-sm inline-flex items-center">
                <Plus className="w-4 h-4 mr-1" /> {KIND_META[lockedKind].postLabel}
              </Link>
            ) : (
              <Button size="sm" onClick={openNew}>
                <Plus className="w-4 h-4 mr-1" /> New {KIND_META[lockedKind]?.title?.replace(/s$/, "") || "Listing"}
              </Button>
            )}
          </div>
        ) : null}
      />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-0 sm:max-w-xs">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, owner or mobile…"
            className="w-full pl-9 h-10 rounded-lg border-line focus:border-admin focus:ring-admin text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          {!lockedKind && (
            <Select value={kind} onChange={(e) => setFilter("kind", e.target.value)} options={KIND_OPTIONS} className="min-w-[130px]" />
          )}
          <Select value={status} onChange={(e) => setFilter("status", e.target.value)} options={STATUS_OPTIONS} className="min-w-[130px]" />
        </div>
      </div>

      <DataState rows={visibleRows} empty={{ title: "No listings match", description: "Try a different search, type or status." }} error={loadError} onRetry={load}>
        <TableCard>
          <Thead>
            <Th>ID</Th>
            <Th>Listing</Th>
            <Th>Type</Th>
            <Th>Owner</Th>
            <Th>Status</Th>
            <Th>Created</Th>
            <Th className="text-right">Actions</Th>
          </Thead>
          <Tbody>
            {visibleRows?.map((r) => {
              const isBusy = busy === rowKey(r);
              return (
                <Tr key={rowKey(r)}>
                  <Td className="text-ink-secondary whitespace-nowrap font-mono text-xs">{r.publicId || "—"}</Td>
                  <Td className="font-medium max-w-xs">
                    <Link to={detailPath(r)} target="_blank" className="hover:text-admin inline-flex items-center gap-1">
                      {r.title} <ExternalLink className="w-3 h-3 opacity-60" />
                    </Link>
                    {r.featured ? <span className="ml-2 text-[10px] font-bold text-amber-600">★ FEATURED</span> : null}
                  </Td>
                  <Td className="text-ink-secondary whitespace-nowrap">{listingKindLabel(r.kind, r.listingType)}</Td>
                  <Td className="text-ink-secondary">
                    <div>{r.ownerName || `#${r.ownerId}`}</div>
                    {r.ownerPhone && (
                      <div className="mt-0.5 flex items-center gap-2 whitespace-nowrap">
                        <a href={`tel:${r.ownerPhone}`} title="Call" className="inline-flex items-center gap-1 text-xs font-semibold text-admin hover:underline">
                          <Phone className="w-3 h-3" /> {r.ownerPhone}
                        </a>
                        <a
                          href={`https://wa.me/91${String(r.ownerPhone).replace(/\D/g, "").slice(-10)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="WhatsApp"
                          className="inline-flex items-center text-emerald-600 hover:text-emerald-700"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </Td>
                  <Td><StatusBadge value={r.status} /></Td>
                  <Td className="text-ink-secondary whitespace-nowrap">{relativeDate(r.createdAt)}</Td>
                  <Td>
                    <div className="flex items-center justify-end gap-1">
                      {/* No Approve step any more — listings are live on
                          submit. What remains is takedown and its undo. */}
                      {has("listings.approve") && r.status !== "active" && (
                        <button title="Republish" disabled={isBusy} onClick={() => republish(r)}
                          className="p-1.5 rounded-md text-green-700 hover:bg-green-50 disabled:opacity-40">
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                      {has("listings.approve") && r.status === "active" && (
                        <button title="Unpublish" disabled={isBusy} onClick={() => { setRejecting(r); setReason(""); }}
                          className="p-1.5 rounded-md text-danger hover:bg-red-50 disabled:opacity-40">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                      {has("listings.feature") && (
                        <button title={r.featured ? "Unfeature" : "Feature"} disabled={isBusy} onClick={() => toggleFeature(r)}
                          className={`p-1.5 rounded-md hover:bg-amber-50 disabled:opacity-40 ${r.featured ? "text-amber-500" : "text-ink-muted"}`}>
                          <Star className="w-4 h-4" fill={r.featured ? "currentColor" : "none"} />
                        </button>
                      )}
                      {has("listings.approve") && (
                        <button title="Edit" disabled={isBusy} onClick={() => openEdit(r)}
                          className="p-1.5 rounded-md text-admin hover:bg-emerald-50 disabled:opacity-40">
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {has("listings.delete") && (
                        <button title="Delete" disabled={isBusy} onClick={() => remove(r)}
                          className="p-1.5 rounded-md text-danger hover:bg-red-50 disabled:opacity-40">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </Tbody>
        </TableCard>
      </DataState>

      <Modal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title="Unpublish listing"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={doReject}>Unpublish listing</Button>
          </div>
        }
      >
        <p className="text-sm text-ink-secondary mb-3">
          This removes the listing from the public site. The owner will be
          notified — optionally tell them why so they can fix it.
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={255}
          placeholder="Reason (optional) — e.g. photos are unclear, price missing…"
          className="w-full rounded-lg border-line focus:border-admin focus:ring-admin text-sm"
        />
      </Modal>

      {editor && (
        <ListingFormModal
          open={!!editor}
          onClose={() => setEditor(null)}
          kind={editor.kind}
          existing={editor.existing}
          onSaved={load}
        />
      )}
    </>
  );
}
