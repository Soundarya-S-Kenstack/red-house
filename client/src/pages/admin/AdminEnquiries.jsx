import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Phone, ExternalLink, Search } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { relativeDate } from "../../lib/format";
import Badge from "../../components/common/Badge";
import { PageHeader, StatusBadge, TableCard, Thead, Th, Tbody, Tr, Td, DataState } from "../../components/admin/ui";

const STATUSES = ["", "new", "contacted", "closed"];

function detailPath(row) {
  return `/property/${row.listingSlug}`;
}

export default function AdminEnquiries() {
  const [rows, setRows] = useState(undefined);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [status, setStatus] = useState("");

  useEffect(() => {
    let stale = false;
    setRows(undefined);
    setLoadError(false);

    Promise.all([
      adminApi.enquiries(status ? { limit: 100, status } : { limit: 100 }),
      adminApi.searchLeads({ limit: 100 }),
    ])
      .then(([enquiriesRes, leadsRes]) => {
        if (stale) return;
        const enquiries = (enquiriesRes.data ?? []).map((r) => ({ ...r, _kind: "enquiry" }));
        const searchLeads = (leadsRes.data ?? []).map((r) => ({ ...r, _kind: "searchLead" }));
        const merged = [...enquiries, ...searchLeads].sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
        );
        setRows(merged);
      })
      .catch(() => { if (!stale) setLoadError(true); });

    return () => { stale = true; };
  }, [status, reloadKey]);

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Every phone number captured across the platform — listing enquiries and locality-search leads, newest first"
      />

      <div className="flex flex-wrap items-center gap-1.5 mb-4">
        <span className="text-xs font-semibold text-ink-muted mr-1">Status (listing enquiries):</span>
        {STATUSES.map((s) => (
          <button
            key={s || "all"}
            onClick={() => setStatus(s)}
            className={`chip capitalize ${status === s ? "chip-active" : ""}`}
          >
            {s || "All"}
          </button>
        ))}
      </div>

      <DataState rows={rows} empty={{ title: "No leads yet", description: "Listing enquiries and locality-search leads will appear here." }} error={loadError} onRetry={() => setReloadKey((k) => k + 1)}>
        <TableCard>
          <Thead>
            <Th>Type</Th>
            <Th>From</Th>
            <Th>Details</Th>
            <Th>Listing / Search</Th>
            <Th>Status</Th>
            <Th>When</Th>
          </Thead>
          <Tbody>
            {rows?.map((r) => (
              <Tr key={`${r._kind}-${r.id}`} className="align-top">
                <Td>
                  {r._kind === "enquiry" ? (
                    <Badge tone="info">Listing Enquiry</Badge>
                  ) : (
                    <Badge tone="accent" icon={<Search className="w-3 h-3" />}>Search Lead</Badge>
                  )}
                </Td>
                <Td>
                  <div className="font-medium">{r.name || "—"}</div>
                  <div className="flex flex-col gap-0.5 mt-1 text-xs">
                    {r.phone && (
                      <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 text-ink-secondary hover:text-admin">
                        <Phone className="w-3 h-3" /> {r.phone}
                      </a>
                    )}
                    {r.email && (
                      <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1 text-ink-secondary hover:text-admin">
                        <Mail className="w-3 h-3" /> {r.email}
                      </a>
                    )}
                  </div>
                </Td>
                <Td className="max-w-xs text-ink-secondary">
                  {r._kind === "enquiry" ? (
                    r.message || "—"
                  ) : (
                    <>
                      <div>{r.locality || r.city || r.district || "—"}</div>
                      {r.searchQuery && <div className="text-xs text-ink-muted mt-0.5 truncate">"{r.searchQuery}"</div>}
                    </>
                  )}
                </Td>
                <Td className="max-w-[200px]">
                  {r._kind === "enquiry" ? (
                    <>
                      {r.listingSlug ? (
                        <Link to={detailPath(r)} target="_blank" className="inline-flex items-center gap-1 hover:text-admin">
                          {r.listingTitle || `#${r.listingId}`} <ExternalLink className="w-3 h-3 opacity-60" />
                        </Link>
                      ) : (
                        <span className="text-ink-muted">{r.listingTitle || `#${r.listingId}`}</span>
                      )}
                      <div className="text-xs text-ink-muted capitalize">{r.listingType}</div>
                    </>
                  ) : r.agentsNotified > 0 ? (
                    <span className="text-emerald-600 font-semibold">{r.agentsNotified} agents notified</span>
                  ) : (
                    <span className="text-ink-muted">No agents matched</span>
                  )}
                </Td>
                <Td>{r._kind === "enquiry" ? <StatusBadge value={r.status} /> : <span className="text-ink-muted">—</span>}</Td>
                <Td className="text-ink-secondary whitespace-nowrap">{relativeDate(r.createdAt)}</Td>
              </Tr>
            ))}
          </Tbody>
        </TableCard>
      </DataState>
    </>
  );
}
