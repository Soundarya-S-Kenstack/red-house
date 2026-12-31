import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { PageHeader, TableCard, Thead, Th, Tbody, Tr, Td, DataState } from "../../components/admin/ui";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import Modal from "../../components/common/Modal";
import ShortForm from "../../components/shorts/ShortForm";
import { REPORT_REASONS } from "../../components/shorts/reportReasons";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { relativeDate } from "../../lib/format";
import { useUiStore } from "../../store/useUiStore";

const VIEWS = [
  { key: "approval", label: "Waiting for approval", path: "/admin/shorts", query: { status: "pending" }, empty: "Nothing waiting for approval" },
  { key: "rejected", label: "Not approved", path: "/admin/shorts", query: { status: "rejected" } },
  { key: "pending", label: "New reports", path: "/admin/shorts/reports", query: { status: "pending" } },
  { key: "handled", label: "Removed after report", path: "/admin/shorts/reports", query: { status: "action_taken" } },
  { key: "dismissed", label: "Dismissed reports", path: "/admin/shorts/reports", query: { status: "dismissed" } },
  { key: "all", label: "All shorts", path: "/admin/shorts" },
];
const TONE = { pending: "warning", published: "success", rejected: "danger", removed: "danger" };
const DONE = { published: "Short is live", rejected: "Short not approved", removed: "Short removed from the site" };

/** Asks for the remarks sent to the partner when a short is rejected or removed. */
function RemarksDialog({ short, status, initial, onSubmit, onClose }) {
  const [note, setNote] = useState(initial);
  const [busy, setBusy] = useState(false);
  const removing = status === "removed";
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await onSubmit(note.trim());
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={removing ? "Remove this short?" : "Reject this short?"} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-secondary">
          {removing ? "It disappears from the site at once. You can restore it later." : "It stays off the site. The partner can correct it and send it again."}
          {" "}{short.agentId ? `${short.agentName} gets your remarks on WhatsApp.` : "Your remarks are kept in the records."}
        </p>
        <label className="block text-sm font-medium text-ink">
          Remarks
          <textarea
            value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={4} required autoFocus
            placeholder="e.g. The price in the video doesn't match the listing."
            className="mt-1 w-full rounded-lg border border-line-strong text-sm font-normal"
          />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy} disabled={!note.trim()}>{removing ? "Remove" : "Reject"}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** One tab's table. Remounted per tab. */
function ShortsTable({ view }) {
  const toast = useUiStore((s) => s.showToast);
  const isReports = view.path.endsWith("/reports");
  const [rows, setRows] = useState(undefined);
  const [next, setNext] = useState(null);
  const [failed, setFailed] = useState(false);
  const [deciding, setDeciding] = useState(null); // { short, status, initial } while asking for remarks
  const [editing, setEditing] = useState(null); // the Red House short being edited

  const load = useCallback((cursor) => api.get(view.path, { ...view.query, cursor })
    .then((d) => {
      // Give reports and shorts one row shape: { key, short, report? }.
      const items = d.items.map((x) => (isReports
        ? { key: x.id, short: x.short, report: x }
        : { key: x.id, short: { id: x.id, title: x.title || x.caption, status: x.status, agentId: x.agent.id, agentName: x.agent.name, poster: x.video.poster, videoUrl: x.video.url }, item: x }));
      setRows((r) => (cursor ? [...r, ...items] : items));
      setNext(d.nextCursor);
      setFailed(false);
    })
    .catch(() => setFailed(true)), [view, isReports]);
  useEffect(() => { load(); }, [load]);

  const run = async (call, message) => {
    try {
      await call();
      toast(message, "success");
      setDeciding(null);
      load();
    } catch (e) {
      toast(e.message, "danger");
    }
  };
  const setStatus = (short, status, note) => run(
    () => api.put(`/admin/shorts/${short.id}/status`, { status, note, videoUrl: short.videoUrl }),
    DONE[status]
  );

  return (
    <>
      <DataState rows={rows} error={failed} onRetry={() => { setFailed(false); load(); }} empty={{ title: view.empty || (isReports ? "No reports here" : "No shorts here") }}>
        <TableCard>
          <Thead><Th>Short</Th><Th>Partner</Th><Th>{isReports ? "Report" : "Views / Likes"}</Th><Th>Status</Th><Th>Date</Th><Th>Actions</Th></Thead>
          <Tbody>
            {rows?.map(({ key, short, report, item }) => (
              <Tr key={key}>
                <Td>
                  <a href={`/shorts/${short.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-3 hover:text-admin">
                    {short.poster && <img src={short.poster} alt="" className="h-14 w-9 rounded object-cover" />}
                    <span className="line-clamp-2 max-w-[220px]">{short.title || "Untitled"}</span><ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                  </a>
                </Td>
                <Td>{short.agentName}</Td>
                <Td className="max-w-xs">
                  {report ? (
                    <><div className="font-medium">{REPORT_REASONS[report.reason]}</div><div className="text-xs text-ink-secondary">{report.description}</div><div className="text-xs text-ink-muted">by {report.reporter}</div></>
                  ) : `${item.counts.views} / ${item.counts.likes}`}
                </Td>
                <Td><Badge tone={TONE[short.status] || "neutral"} className="capitalize">{short.status}</Badge></Td>
                <Td className="whitespace-nowrap">{relativeDate(report ? report.createdAt : item.publishedAt)}</Td>
                <Td>
                  <div className="flex gap-2">
                    {report?.status === "pending" && <Button size="sm" variant="outline" onClick={() => run(() => api.put(`/admin/shorts/reports/${report.id}/dismiss`), "Report dismissed")}>Dismiss</Button>}
                    {item && (
  <Button
    size="sm"
    variant="outline"
    onClick={() => setEditing(item)}
  >
    Edit
  </Button>
)}
                    {["pending", "rejected"].includes(short.status) && <Button size="sm" onClick={() => setStatus(short, "published")}>Approve</Button>}
                    {short.status === "pending" && <Button size="sm" variant="outline" onClick={() => setDeciding({ short, status: "rejected", initial: "" })}>Reject</Button>}
                    {["published", "archived"].includes(short.status) && <Button size="sm" variant="danger" onClick={() => setDeciding({ short, status: "removed", initial: report ? REPORT_REASONS[report.reason] : "" })}>Remove</Button>}
                    {short.status === "removed" && <Button size="sm" variant="outline" onClick={() => setStatus(short, "published")}>Restore</Button>}
                  </div>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </TableCard>
        {next && <Button variant="outline" className="mx-auto mt-5 flex" onClick={() => load(next)}>Load more</Button>}
      </DataState>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit short" size="lg">
        {editing && <ShortForm asRedHouse short={editing} onDone={() => { setEditing(null); load(); }} />}
      </Modal>
      {deciding && (
        <RemarksDialog
          {...deciding} onClose={() => setDeciding(null)}
          onSubmit={(note) => setStatus(deciding.short, deciding.status, note)}
        />
      )}
    </>
  );
}

export default function AdminShorts() {
  const [view, setView] = useState(VIEWS[0]);
  const [creating, setCreating] = useState(false);
  const [posted, setPosted] = useState(0); // remounts the table, so a new short shows
  const onPosted = () => {
    setCreating(false);
    setPosted((n) => n + 1);
    setView(VIEWS.find((v) => v.key === "all"));
  };
  return (
    <>
      <PageHeader
        title="Shorts" subtitle="Approve new videos before they go live, and review reported ones"
        actions={<Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>Create short</Button>}
      />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Show">
        {VIEWS.map((v) => <button key={v.key} type="button" aria-pressed={v === view} onClick={() => setView(v)} className={cn("chip", v === view && "chip-active")}>{v.label}</button>)}
      </div>
      <ShortsTable key={`${view.key}-${posted}`} view={view} />
      <Modal open={creating} onClose={() => setCreating(false)} title="Create short" size="lg">
        {creating && <ShortForm asRedHouse onDone={onPosted} />}
      </Modal>
    </>
  );
}
