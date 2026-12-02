import { useEffect, useState } from "react";
import { Search, Ban, CheckCircle2 } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { useAuth } from "../../hooks/useAuth";
import { useUiStore } from "../../store/useUiStore";
import { useDebounce } from "../../hooks/useDebounce";
import { relativeDate } from "../../lib/format";
import { PageHeader, StatusBadge, TableCard, Thead, Th, Tbody, Tr, Td, DataState } from "../../components/admin/ui";

const STATUS_FILTERS = ["", "active", "suspended"];

export default function AdminUsers() {
  const [rows, setRows] = useState(undefined);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(null);
  const debounced = useDebounce(search, 300);
  const { has } = useAuth();
  const canManage = has("users.manage");
  const toast = useUiStore((s) => s.showToast);

  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setRows(undefined);
    setLoadError(false);
    const q = { limit: 100 };
    if (debounced) q.search = debounced;
    if (status) q.status = status;
    adminApi.users(q)
      .then((res) => setRows(res.data ?? []))
      .catch(() => setLoadError(true));
  }, [debounced, status, reloadKey]);

  const toggle = async (u) => {
    const next = u.status === "suspended" ? "active" : "suspended";
    if (next === "suspended" && !confirm(`Suspend ${u.name}? They won’t be able to log in.`)) return;
    setBusy(u.id);
    try {
      await adminApi.setUserStatus(u.id, next);
      setRows((s) => s.map((x) => (x.id === u.id ? { ...x, status: next } : x)));
      toast(`User ${next === "suspended" ? "suspended" : "reactivated"}`, "success");
    } catch (e) {
      toast(e.message || "Could not update user", "danger");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="Users" subtitle="Everyone registered on the platform" />

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email or phone…"
            className="w-full pl-9 rounded-lg border-line focus:border-admin focus:ring-admin text-sm"
          />
        </div>
        <div className="flex items-center gap-1">
          {STATUS_FILTERS.map((s) => (
            <button key={s || "all"} onClick={() => setStatus(s)} className={`chip capitalize ${status === s ? "chip-active" : ""}`}>
              {s || "All"}
            </button>
          ))}
        </div>
      </div>

      <DataState rows={rows} empty={{ title: "No users found" }} error={loadError} onRetry={() => setReloadKey((k) => k + 1)}>
        <TableCard>
          <Thead>
            <Th>Name</Th>
            <Th>Contact</Th>
            <Th>Role</Th>
            <Th>Status</Th>
            <Th>Joined</Th>
            {canManage && <Th className="text-right">Action</Th>}
          </Thead>
          <Tbody>
            {rows?.map((u) => (
              <Tr key={u.id}>
                <Td className="font-medium">{u.name}</Td>
                <Td className="text-ink-secondary">
                  <div>{u.email || "—"}</div>
                  {u.phone ? <a href={`tel:${u.phone}`} className="text-xs font-semibold text-admin hover:underline">{u.phone}</a> : null}
                </Td>
                <Td className="capitalize text-ink-secondary">{u.role?.replace("_", " ")}</Td>
                <Td><StatusBadge value={u.status} /></Td>
                <Td className="text-ink-secondary whitespace-nowrap">{relativeDate(u.createdAt)}</Td>
                {canManage && (
                  <Td className="text-right">
                    {u.role === "super_admin" ? (
                      <span className="text-xs text-ink-muted">—</span>
                    ) : u.status === "suspended" ? (
                      <button disabled={busy === u.id} onClick={() => toggle(u)}
                        className="btn-outline btn-sm text-green-700 disabled:opacity-40">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Reactivate
                      </button>
                    ) : (
                      <button disabled={busy === u.id} onClick={() => toggle(u)}
                        className="btn-outline btn-sm text-danger disabled:opacity-40">
                        <Ban className="w-3.5 h-3.5" /> Suspend
                      </button>
                    )}
                  </Td>
                )}
              </Tr>
            ))}
          </Tbody>
        </TableCard>
      </DataState>
    </>
  );
}
