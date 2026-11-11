import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Phone, Mail, MessageSquare, Search } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { relativeDate } from "../../lib/format";
import {
  PageHeader, StatusBadge, TableCard, Thead, Th, Tbody, Tr, Td, DataState, Select
} from "../../components/admin/ui";

const NEXT = { new: "contacted", contacted: "closed" };
const NEXT_LABEL = { new: "Mark contacted", contacted: "Mark closed" };
const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];

export default function AgentEnquiries() {
  const [rows, setRows] = useState(undefined);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState(null);
  const toast = useUiStore((s) => s.showToast);

  const load = () => {
    const query = status ? { status } : undefined;
    api.get("/enquiries/mine", query)
      .then((res) => setRows(res?.data || []))
      .catch(() => setRows([]));
  };

  useEffect(load, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    if (!rows) return rows;
    if (!q) return rows;
    const needle = q.toLowerCase();
    return rows.filter((r) =>
      `${r.name || ""} ${r.phone || ""} ${r.email || ""} ${r.listingTitle || ""}`.toLowerCase().includes(needle)
    );
  }, [rows, q]);

  const advance = async (row) => {
    const next = NEXT[row.status];
    if (!next) return;
    setBusyId(row.id);
    try {
      await api.put(`/enquiries/${row.id}/status`, { status: next });
      setRows((s) => s.map((r) => (r.id === row.id ? { ...r, status: next } : r)));
      toast(`Lead marked ${next}`, "success");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update lead", "danger");
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    if (!rows) return { total: 0, new: 0, contacted: 0, closed: 0 };
    return {
      total: rows.length,
      new: rows.filter((r) => r.status === "new").length,
      contacted: rows.filter((r) => r.status === "contacted").length,
      closed: rows.filter((r) => r.status === "closed").length,
    };
  }, [rows]);

  return (
    <>
      <PageHeader
        title="Leads / Enquiries"
        subtitle="People who reached out about your listings. Move each lead through your pipeline."
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {[
          { label: "Total", value: counts.total, color: "bg-agent-light text-agent-dark" },
          { label: "New", value: counts.new, color: "bg-blue-50 text-blue-600" },
          { label: "Contacted", value: counts.contacted, color: "bg-amber-50 text-amber-600" },
          { label: "Closed", value: counts.closed, color: "bg-emerald-50 text-emerald-600" },
        ].map((c) => (
          <div key={c.label} className="card p-4">
            <div className={`inline-flex text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${c.color}`}>{c.label}</div>
            <div className="mt-2 text-2xl font-extrabold text-ink tabular-nums">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="card p-4 mb-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, phone, listing…"
              className="w-full pl-9 h-10 rounded-lg border border-line bg-white text-sm font-medium focus:border-agent focus:ring-agent"
            />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} />
        </div>
      </div>

      <DataState rows={filtered} empty={{ title: "No leads yet", description: "Share your listings to start receiving enquiries.", icon: <MessageSquare className="w-6 h-6" /> }}>
        <TableCard>
          <Thead>
            <Th>Enquirer</Th>
            <Th>Listing</Th>
            <Th>Message</Th>
            <Th>When</Th>
            <Th>Status</Th>
            <Th className="text-right">Action</Th>
          </Thead>
          <Tbody>
            {(filtered || []).map((r) => (
              <Tr key={r.id}>
                <Td>
                  <div className="font-semibold">{r.name}</div>
                  <div className="flex flex-col gap-0.5 text-xs text-ink-secondary mt-0.5">
                    <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 hover:text-agent-dark">
                      <Phone className="w-3 h-3" /> {r.phone}
                    </a>
                    {r.email && (
                      <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1 hover:text-agent-dark">
                        <Mail className="w-3 h-3" /> {r.email}
                      </a>
                    )}
                  </div>
                </Td>
                <Td>
                  {r.listingSlug ? (
                    <Link to={`/property/${r.listingSlug}`} className="hover:text-agent-dark font-medium">
                      {r.listingTitle || "View"}
                    </Link>
                  ) : (
                    <span className="text-ink-muted">{r.listingTitle || "—"}</span>
                  )}
                </Td>
                <Td className="max-w-xs text-ink-secondary text-xs">{r.message || "—"}</Td>
                <Td className="text-ink-muted whitespace-nowrap">{relativeDate(r.createdAt)}</Td>
                <Td><StatusBadge value={r.status} /></Td>
                <Td className="text-right">
                  {NEXT[r.status] ? (
                    <button
                      onClick={() => advance(r)}
                      disabled={busyId === r.id}
                      className="btn-outline btn-sm disabled:opacity-50"
                    >
                      {NEXT_LABEL[r.status]}
                    </button>
                  ) : (
                    <span className="text-xs text-ink-muted">—</span>
                  )}
                </Td>
              </Tr>
            ))}
          </Tbody>
        </TableCard>
      </DataState>
    </>
  );
}
