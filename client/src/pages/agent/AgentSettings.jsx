import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { User, ShieldAlert, Upload, Check, Circle, Building2, Phone, Mail, BadgeCheck, Trash2 } from "lucide-react";
import Input from "../../components/common/Input";
import Select from "../../components/common/Select";
import Button from "../../components/common/Button";
import Badge from "../../components/common/Badge";
import Avatar from "../../components/common/Avatar";
import Modal from "../../components/common/Modal";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { useAuthStore } from "../../store/useAuthStore";
import { cn } from "../../lib/cn";
import { SPECIALIZATION_OPTIONS } from "../../lib/bilingual";

const TABS = [
  { key: "account",  label: "Account",   icon: User },
  { key: "kyc",      label: "KYC",       icon: BadgeCheck },
];

const DOCS = [
  { key: "idProof",      label: "ID Proof",           hint: "Aadhaar / PAN / Passport" },
  { key: "addressProof", label: "Address Proof",      hint: "Utility bill / Rent agreement" },
  { key: "rera",         label: "RERA Certificate",   hint: "Optional — required for builders" },
  { key: "gst",          label: "GST Certificate",    hint: "Optional" },
];

/**
 * Agent Settings — account, password, KYC, plan.
 * Tab persisted in URL (?tab=account) so deep links work.
 */
export default function AgentSettings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "account";
  const setTab = (k) => { const n = new URLSearchParams(params); n.set("tab", k); setParams(n); };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Settings</h1>
        <p className="text-sm text-ink-secondary mt-1">Manage your account, security, verification and plan.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        {/* Sidebar tabs */}
        <aside className="lg:sticky lg:top-24 self-start">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar bg-white border border-line rounded-2xl p-2">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    "flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition text-left",
                    active ? "bg-blue-50 text-blue-600" : "text-ink-secondary hover:bg-slate-50"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0">
          {tab === "account"  && <AccountTab />}
          {tab === "kyc"      && <KycTab />}
        </div>
      </div>
    </div>
  );
}

/* ---------- Account tab ---------- */
function AccountTab() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const toast = useUiStore((s) => s.showToast);
  const [f, setF] = useState({ name: "", phone: "", email: "", agencyName: "", specialization: "Residential", bio: "" });
  const [avatar, setAvatar] = useState(user?.avatar || null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api.get("/agents/me").then((data) => {
      setF({
        name: data.name || user?.name || "",
        phone: data.phone || user?.phone || "",
        email: data.email || user?.email || "",
        agencyName: data.agency || "",
        specialization: data.specialization || "Residential",
        bio: data.bio || "",
      });
      if (data.avatar) setAvatar(data.avatar);
    }).catch(() => {
      setF((s) => ({ ...s, name: user?.name || "", phone: user?.phone || "", email: user?.email || "" }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api.put("/agents/me", {
        name: f.name, phone: f.phone, email: f.email,
        agencyName: f.agencyName, specialization: f.specialization, bio: f.bio,
      });
      setUser({ name: updated.name || f.name, email: updated.email || f.email, phone: updated.phone || f.phone });
      toast("Account updated", "success");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not save account", "danger");
    } finally {
      setBusy(false);
    }
  };

  const onAvatarPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // let user re-pick same file
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      toast("Choose an image file", "warning");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("Image too large (max 5 MB)", "warning");
      return;
    }
    // Optimistic preview
    const previewUrl = URL.createObjectURL(file);
    setAvatar(previewUrl);
    setUploading(true);
    try {
      const res = await api.upload("/agents/me/avatar", file, "avatar");
      const url = res?.url || res?.avatar;
      if (url) {
        setAvatar(url);
        setUser({ avatar: url });
      }
      toast("Photo updated", "success");
    } catch (err) {
      setAvatar(user?.avatar || null);
      toast(err instanceof ApiError ? err.message : "Upload failed", "danger");
    } finally {
      URL.revokeObjectURL(previewUrl);
      setUploading(false);
    }
  };

  return (
    <div className="bg-white border border-line rounded-2xl p-6 space-y-5">
      <div>
        <h2 className="text-lg font-bold text-ink">Account information</h2>
        <p className="text-sm text-ink-secondary mt-0.5">This info shows on your public profile and helps buyers reach you.</p>
      </div>

      <div className="flex items-center gap-4 pb-5 border-b border-line">
        <div className="relative">
          <Avatar
            src={avatar}
            alt={f.name || "Avatar"}
            className={cn("w-20 h-20 ring-4 ring-blue-50", uploading && "opacity-60")}
          />
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-6 h-6 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
            </div>
          )}
        </div>
        <div>
          <div className="font-bold text-ink">{f.name || "—"}</div>
          <div className="text-xs text-ink-muted mt-0.5">Channel Partner</div>
          <label className={cn(
            "mt-2 h-8 px-3 rounded-lg border border-line text-xs font-bold text-ink-secondary hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer",
            uploading && "opacity-60 pointer-events-none"
          )}>
            <Upload className="w-3.5 h-3.5" /> {uploading ? "Uploading…" : "Change photo"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onAvatarPick}
              disabled={uploading}
            />
          </label>
          <div className="text-[10px] text-ink-muted mt-1">JPG or PNG, max 5 MB.</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Full name"    value={f.name}   onChange={(e) => set("name", e.target.value)}   prefix={<User className="w-4 h-4 text-ink-muted" />} />
        <Input label="Phone"        value={f.phone}  onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} prefix={<Phone className="w-4 h-4 text-ink-muted" />} />
        <Input label="Email"        value={f.email}  onChange={(e) => set("email", e.target.value)}  prefix={<Mail className="w-4 h-4 text-ink-muted" />} type="email" />
        <Input label="Agency name"  value={f.agencyName} onChange={(e) => set("agencyName", e.target.value)} prefix={<Building2 className="w-4 h-4 text-ink-muted" />} />
        <Select
          label="Specialization"
          value={f.specialization}
          onChange={(e) => set("specialization", e.target.value)}
          options={SPECIALIZATION_OPTIONS}
          className="sm:col-span-2"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Bio</label>
        <textarea
          className="w-full border border-line rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]"
          value={f.bio}
          onChange={(e) => set("bio", e.target.value)}
          placeholder="Your experience, specialties, service areas"
        />
      </div>

      <div className="flex justify-end pt-2 border-t border-line">
        <Button onClick={save} disabled={busy} className="bg-blue-600 hover:bg-blue-700 text-white border-0">
          {busy ? "Saving…" : "Save changes"}
        </Button>
      </div>

      <DangerZone />
    </div>
  );
}

/* ---------- Danger zone: permanent account deletion ---------- */
function DangerZone() {
  const toast = useUiStore((s) => s.showToast);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  // "confirm" = read the warning and type DELETE; "otp" = enter the code.
  const [step, setStep] = useState("confirm");
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    if (busy) return; // never strand a half-finished deletion
    setOpen(false);
    setStep("confirm");
    setTyped("");
    setCode("");
    setHint("");
    setError("");
  };

  const sendOtp = async () => {
    setError("");
    setBusy(true);
    try {
      const res = await api.post("/agents/me/delete-otp");
      setHint(res?.phoneHint || "");
      setStep("otp");
      toast("Confirmation code sent to your registered mobile", "info");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not send the confirmation code");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    setError("");
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code sent to your mobile.");
      return;
    }
    setBusy(true);
    try {
      await api.delete("/agents/me", { code });
      // The session is dead server-side; clear it locally before leaving so the
      // app can't briefly render agent screens for a deleted account.
      logout();
      toast("Your account has been deleted", "success");
      navigate("/", { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete your account");
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mt-6 sm:mt-2 pt-5 border-t border-line">
        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-white text-danger flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold text-ink">Delete account</h3>
              <p className="text-sm text-ink-secondary mt-0.5">
                Permanently closes your channel partner account and removes your public
                profile and listings. This can't be undone.
              </p>
              <Button
                variant="danger"
                size="sm"
                className="mt-3"
                onClick={() => setOpen(true)}
              >
                Delete my account
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Modal open={open} onClose={close} title="Delete account" size="sm">
        {step === "confirm" ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-danger shrink-0 mt-0.5" />
              <p className="text-sm text-ink-secondary">
                This permanently deletes your channel partner profile, your public page
                and your listings. You'll be signed out on every device. This action
                cannot be undone.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Type <span className="font-bold text-ink">DELETE</span> to continue
              </label>
              <Input
                value={typed}
                onChange={(e) => setTyped(e.target.value.toUpperCase())}
                placeholder="DELETE"
                autoComplete="off"
              />
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" onClick={close} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={sendOtp} disabled={busy || typed !== "DELETE"}>
                {busy ? "Sending…" : "Send confirmation code"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-ink-secondary">
              We sent a 6-digit code to your registered mobile
              {hint ? <> <span className="font-semibold text-ink">{hint}</span></> : null}.
              Enter it below to permanently delete your account.
            </p>
            <div>
              <label className="block text-sm font-medium mb-1">Confirmation code</label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                inputMode="numeric"
                autoComplete="one-time-code"
              />
            </div>
            {error && <div className="text-sm text-danger">{error}</div>}
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" onClick={sendOtp} disabled={busy}>Resend code</Button>
              <Button variant="danger" onClick={confirmDelete} disabled={busy || code.length !== 6}>
                {busy ? "Deleting…" : "Delete permanently"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ---------- KYC tab ---------- */
function KycTab() {
  const toast = useUiStore((s) => s.showToast);
  const [docs, setDocs] = useState({});

  useEffect(() => {
    api.get("/agents/me").then((d) => setDocs(d.documents || {})).catch(() => setDocs({}));
  }, []);

  const upload = async (key, file) => {
    if (!file) return;
    setDocs((s) => ({ ...s, [key]: { name: file.name, status: "uploading" } }));
    try {
      const res = await api.upload(`/agents/me/documents/${key}`, file, "file");
      setDocs((s) => ({ ...s, [key]: { name: file.name, url: res?.url, status: "pending" } }));
      toast(`${DOCS.find((d) => d.key === key)?.label} uploaded — pending review`, "success");
    } catch (e) {
      setDocs((s) => ({ ...s, [key]: { ...s[key], status: "failed" } }));
      toast(e instanceof ApiError ? e.message : "Upload failed", "danger");
    }
  };

  const done = DOCS.filter((d) => docs[d.key]?.status === "verified").length;
  const pct = Math.round((done / DOCS.length) * 100);

  return (
    <div className="bg-white border border-line rounded-2xl p-6 space-y-5">
      <div>
        <h2 className="text-lg font-bold text-ink">KYC verification</h2>
        <p className="text-sm text-ink-secondary mt-0.5">Complete verification to unlock a verified badge and higher listing limits.</p>
      </div>

      <div className="rounded-2xl bg-blue-50/60 border border-blue-100 p-4 flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-white text-blue-600 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <div className="font-bold text-ink">Verification progress</div>
            <span className="text-xs font-bold text-blue-600 tabular-nums">{pct}% complete</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-white overflow-hidden">
            <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {DOCS.map((d) => {
          const doc = docs[d.key];
          const status = doc?.status || "missing";
          return (
            <div key={d.key} className="border border-line rounded-xl p-4 flex items-start gap-3">
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center shrink-0",
                status === "verified" ? "bg-emerald-50 text-emerald-600" :
                status === "pending"  ? "bg-amber-50 text-amber-600" :
                status === "failed"   ? "bg-red-50 text-danger" :
                                        "bg-slate-100 text-ink-muted"
              )}>
                {status === "verified" ? <Check className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="font-bold text-sm text-ink">{d.label}</div>
                  <Badge
                    tone={status === "verified" ? "success" : status === "pending" ? "warning" : status === "failed" ? "danger" : "neutral"}
                    className="capitalize"
                  >
                    {status === "missing" ? "Not uploaded" : status}
                  </Badge>
                </div>
                <div className="text-xs text-ink-muted mt-0.5">{d.hint}</div>
                {doc?.name && <div className="text-xs text-ink-secondary mt-1 truncate">{doc.name}</div>}
                <label className="mt-3 inline-flex items-center gap-2 h-8 px-3 rounded-lg border border-line text-xs font-bold text-ink-secondary hover:bg-blue-50 hover:border-blue-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> {status === "missing" ? "Upload" : "Replace"}
                  <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => upload(d.key, e.target.files?.[0])} />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

