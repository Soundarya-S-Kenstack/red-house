import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Archive, Clapperboard, Eye, Heart, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { DataState } from "../../components/admin/ui";
import PartnerProfileHeader from "../../components/agent/PartnerProfileHeader";
import Button from "../../components/common/Button";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import Modal from "../../components/common/Modal";
import ShortForm from "../../components/shorts/ShortForm";
import ShortTile, { SHORT_GRID } from "../../components/shorts/ShortTile";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { shortName } from "../../lib/shorts";
import { shareLink } from "../../lib/share";
import { useAuthStore } from "../../store/useAuthStore";
import { useUiStore } from "../../store/useUiStore";

export default function AgentShorts() {
  const toast = useUiStore((s) => s.showToast);
  const user = useAuthStore((s) => s.user);
  const [profile, setProfile] = useState(null);
  const [totals, setTotals] = useState(null);
  const [rows, setRows] = useState(undefined);
  const [next, setNext] = useState(null);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(null); // the short whose options are open
  const [form, setForm] = useState(null); // { short? } while the form is open
  const [deleting, setDeleting] = useState(null);

  const load = useCallback((cursor) => api.get("/agent/shorts", { cursor })
    .then((d) => {
      setRows((r) => (cursor ? [...r, ...d.items] : d.items));
      if (d.totals) setTotals(d.totals);
      setNext(d.nextCursor);
      setFailed(false);
    })
    .catch(() => setFailed(true)), []);
  useEffect(() => { load(); }, [load]);
  // Without it the header still shows the signed-in account's name and photo.
  useEffect(() => { api.get("/agents/me").then(setProfile).catch(() => {}); }, []);

  const setStatus = async (short, status) => {
    try {
      const updated = await api.put(`/agent/shorts/${short.id}`, { status });
      setRows((r) => r.map((s) => (s.id === short.id ? updated : s)));
      toast(status === "published" ? "Short is live" : "Short hidden", "success");
    } catch (e) {
      toast(e.message, "danger");
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/agent/shorts/${deleting.id}`);
      setRows((r) => r.filter((s) => s.id !== deleting.id));
      setTotals((t) => t && {
        shorts: t.shorts - 1,
        views: t.views - deleting.counts.views,
        likes: t.likes - deleting.counts.likes,
      });
      setDeleting(null);
      toast("Short deleted", "success");
    } catch (e) {
      toast(e.message, "danger");
    }
  };

  const name = profile?.name || user?.name;
  const options = menu ? [
    { label: "Edit", icon: Pencil, run: () => setForm({ short: menu }) },
    menu.status === "published" && { label: "Hide", icon: Archive, run: () => setStatus(menu, "archived") },
    menu.status === "archived" && { label: "Publish again", icon: Upload, run: () => setStatus(menu, "published") },
    { label: "Delete", icon: Trash2, danger: true, run: () => setDeleting(menu) },
  ].filter(Boolean) : [];

  return (
    <div className="mx-auto max-w-6xl">
      <PartnerProfileHeader
        name={name} avatar={profile?.avatar || user?.avatar} verified={profile?.verified}
        stats={[["Shorts", totals?.shorts, Clapperboard], ["Views", totals?.views, Eye], ["Likes", totals?.likes, Heart]]}
        subtitle={profile?.contactName !== name && profile?.contactName}
        specialization={profile?.specialization} bio={profile?.bio}
        place={[...new Set([profile?.city, profile?.district].filter(Boolean))].join(", ")}
      >
        <Button size="sm" className="w-full sm:w-auto" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setForm({})}>Post a short</Button>
        <Button as={Link} to="/agent/settings?tab=account" variant="outline" size="sm" className="flex-1 sm:flex-none">Edit profile</Button>
        {profile?.id && (
          <Button
            variant="outline" size="sm" className="flex-1 sm:flex-none"
            onClick={() => shareLink({ title: name, url: `${window.location.origin}/agents/${profile.id}`, toast })}
          >
            Share profile
          </Button>
        )}
      </PartnerProfileHeader>

      <h2 className="mb-4 mt-8 text-xl font-bold text-ink">Your shorts</h2>
      <DataState rows={rows} error={failed} onRetry={() => { setFailed(false); load(); }} empty={{ title: "No shorts yet", description: "Post a video of up to 60 seconds to reach more buyers.", icon: <Clapperboard /> }}>
        <ul className={SHORT_GRID}>
          {rows?.map((s) => <ShortTile key={s.id} short={s} onMenu={() => setMenu(s)} />)}
        </ul>
        {next && <Button variant="outline" className="mx-auto mt-6 flex" onClick={() => load(next)}>Load more</Button>}
      </DataState>

      <Modal open={Boolean(menu)} onClose={() => setMenu(null)} title={menu ? shortName(menu) : ""} size="sm">
        <ul className="-m-3 divide-y divide-line sm:-m-5">
          {options.map(({ label, icon: Icon, danger, run }) => (
            <li key={label}>
              <button
                type="button" onClick={() => { setMenu(null); run(); }}
                className={cn("flex w-full items-center justify-center gap-2 py-3.5 text-sm font-semibold hover:bg-surface-muted", danger ? "text-danger" : "text-ink")}
              >
                <Icon className="h-4 w-4" />{label}
              </button>
            </li>
          ))}
        </ul>
      </Modal>
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.short ? "Edit short" : "Post a short"} size="lg">
        {form && <ShortForm short={form.short} onDone={() => { setForm(null); load(); }} />}
      </Modal>
      <ConfirmDialog
        open={Boolean(deleting)} title="Delete this short?" message="The video and its likes will be gone for good."
        onConfirm={remove} onClose={() => setDeleting(null)}
      />
    </div>
  );
}
