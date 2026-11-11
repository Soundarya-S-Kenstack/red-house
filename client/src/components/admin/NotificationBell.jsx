import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { relativeDate } from "../../lib/format";
import { useClickOutside } from "../../hooks/useClickOutside";

/** Topbar notifications bell with an unread badge and a dropdown feed. */
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(undefined);
  const [unread, setUnread] = useState(0);
  const ref = useClickOutside(() => setOpen(false));

  const loadCount = () => adminApi.unreadCount().then((d) => setUnread(d?.unreadCount ?? 0)).catch(() => {});

  useEffect(() => { loadCount(); }, []);

  useEffect(() => {
    if (!open) return;
    setItems(undefined);
    adminApi.notifications({ limit: 8 }).then((res) => setItems(res.data ?? res ?? [])).catch(() => setItems([]));
  }, [open]);

  const markAll = async () => {
    try {
      await adminApi.markAllRead();
      setUnread(0);
      setItems((s) => s?.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
    } catch { /* ignore */ }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted hover:text-ink transition"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-xs sm:w-80 rounded-xl border border-line bg-white shadow-pop overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line">
            <span className="font-semibold text-sm">Notifications</span>
            {unread > 0 && (
              <button onClick={markAll} className="inline-flex items-center gap-1 text-xs text-admin hover:underline">
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto no-scrollbar">
            {items === undefined ? (
              <div className="p-4 space-y-2">
                {[...Array(3)].map((_, i) => <div key={i} className="h-10 skeleton rounded-lg" />)}
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-muted">You're all caught up.</div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={`px-4 py-3 border-b border-line last:border-0 ${!n.readAt ? "bg-brand-light/40" : ""}`}
                >
                  <p className="text-sm font-medium text-ink">{n.title}</p>
                  {n.body && <p className="text-xs text-ink-secondary mt-0.5 line-clamp-2">{n.body}</p>}
                  <p className="text-[11px] text-ink-muted mt-1">{relativeDate(n.createdAt)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
