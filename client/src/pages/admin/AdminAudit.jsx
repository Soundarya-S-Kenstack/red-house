import { useEffect, useState } from "react";
import { adminApi } from "../../lib/adminApi";
import { relativeDate } from "../../lib/format";
import Badge from "../../components/common/Badge";
import { PageHeader, TableCard, Thead, Th, Tbody, Tr, Td, DataState } from "../../components/admin/ui";

const ENTITIES = ["", "property", "project", "product", "service", "user", "agent"];

/** Colour-code the action verb so approvals/deletes read at a glance. */
function actionTone(action) {
  if (action.includes("approve") || action.includes("create")) return "success";
  if (action.includes("reject") || action.includes("delete")) return "danger";
  if (action.includes("feature") || action.includes("update") || action.includes("flags")) return "info";
  return "neutral";
}

function ValueList({ values }) {
  if (!values || typeof values !== "object") return <span className="text-ink-muted">—</span>;
  const entries = Object.entries(values).filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!entries.length) return <span className="text-ink-muted">—</span>;
  return (
    <div className="flex flex-col gap-0.5">
      {entries.map(([k, v]) => (
        <span key={k} className="text-xs">
          <span className="text-ink-muted">{k}:</span> {String(v)}
        </span>
      ))}
    </div>
  );
}

export default function AdminAudit() {
  const [rows, setRows] = useState(undefined);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [entity, setEntity] = useState("");

  useEffect(() => {
    setRows(undefined);
    setLoadError(false);
    const q = { limit: 100 };
    if (entity) q.entityType = entity;
    adminApi.auditLogs(q).then((res) => setRows(res.data ?? []))
      .catch(() => setLoadError(true));
  }, [entity, reloadKey]);

  return (
    <>
      <PageHeader
        title="Audit Logs"
        subtitle="A record of every moderation and management action taken by admins"
      />

      <div className="flex flex-wrap items-center gap-1 mb-4">
        {ENTITIES.map((e) => (
          <button
            key={e || "all"}
            onClick={() => setEntity(e)}
            className={`chip capitalize ${entity === e ? "chip-active" : ""}`}
          >
            {e || "All"}
          </button>
        ))}
      </div>

      <DataState rows={rows} empty={{ title: "No activity recorded yet" }} error={loadError} onRetry={() => setReloadKey((k) => k + 1)}>
        <TableCard>
          <Thead>
            <Th>Action</Th>
            <Th>Entity</Th>
            <Th>Actor</Th>
            <Th>Before</Th>
            <Th>After</Th>
            <Th>When</Th>
          </Thead>
          <Tbody>
            {rows?.map((r) => (
              <Tr key={r.id} className="align-top">
                <Td><Badge tone={actionTone(r.action)}>{r.action}</Badge></Td>
                <Td className="text-ink-secondary whitespace-nowrap">
                  <span className="capitalize">{r.entityType}</span>
                  {r.entityId ? <span className="text-ink-muted"> #{r.entityId}</span> : null}
                </Td>
                <Td className="text-ink-secondary whitespace-nowrap">
                  {r.actorName || (r.actorId ? `#${r.actorId}` : "System")}
                </Td>
                <Td><ValueList values={r.oldValues} /></Td>
                <Td><ValueList values={r.newValues} /></Td>
                <Td className="text-ink-secondary whitespace-nowrap">{relativeDate(r.createdAt)}</Td>
              </Tr>
            ))}
          </Tbody>
        </TableCard>
      </DataState>
    </>
  );
}
