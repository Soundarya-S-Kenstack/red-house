import { useState } from "react";
import { Link } from "react-router-dom";
import { Shield, Mail, Phone, Database, MapPin, Tag, Layers, User, Lock, Image as ImageIcon } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { useAuthStore } from "../../store/useAuthStore";
import { useUiStore } from "../../store/useUiStore";
import { adminApi } from "../../lib/adminApi";
import { PageHeader, SectionHeader } from "../../components/admin/ui";
import DirectoryPasswordCard from "../../components/admin/DirectoryPasswordCard";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";

const MASTER_LINKS = [
  { label: "Locations", desc: "Districts, cities & areas", icon: MapPin },
  { label: "Amenities", desc: "Listing amenities", icon: Layers },
  { label: "Types & Categories", desc: "Property, project & product types", icon: Tag },
];

const inputCls = "w-full rounded-lg border-line focus:border-admin focus:ring-admin text-sm";

export default function AdminSettings() {
  const { user, permissions, role } = useAuth();
  const setUser = useAuthStore((s) => s.setUser);
  const toast = useUiStore((s) => s.showToast);

  // Profile form
  const [profile, setProfile] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: user?.phone || "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await adminApi.updateProfile(profile);
      setUser(updated);
      toast("Profile updated", "success");
    } catch (err) {
      toast(err.message || "Update failed", "danger");
    } finally {
      setSavingProfile(false);
    }
  };

  // Password form
  const [pw, setPw] = useState({ newPassword: "", confirmPassword: "" });
  const [savingPw, setSavingPw] = useState(false);
  const savePw = async (e) => {
    e.preventDefault();
    if (pw.newPassword.length < 6) {
      toast("New password must be at least 6 characters", "danger");
      return;
    }
    if (pw.newPassword !== pw.confirmPassword) {
      toast("Passwords do not match", "danger");
      return;
    }
    setSavingPw(true);
    try {
      await adminApi.changePassword({ newPassword: pw.newPassword });
      setPw({ newPassword: "", confirmPassword: "" });
      toast("Password changed", "success");
    } catch (err) {
      toast(err.message || "Password change failed", "danger");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Your account, security and platform configuration" />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Account card */}
        <div className="lg:col-span-1">
          <div className="card p-6">
            <div className="flex items-center gap-3">
              <span className="w-14 h-14 rounded-2xl bg-admin text-white text-xl font-bold flex items-center justify-center">
                {(user?.name || "A")[0].toUpperCase()}
              </span>
              <div className="min-w-0">
                <div className="font-semibold text-ink truncate">{user?.name}</div>
                <Badge tone="info" className="capitalize mt-1">
                  <Shield className="w-3 h-3" /> {role?.replace("_", " ")}
                </Badge>
              </div>
            </div>
            <dl className="mt-5 space-y-3 text-sm">
              {user?.email && (
                <div className="flex items-center gap-2 text-ink-secondary">
                  <Mail className="w-4 h-4 text-ink-muted shrink-0" /> <span className="truncate">{user.email}</span>
                </div>
              )}
              {user?.phone && (
                <div className="flex items-center gap-2 text-ink-secondary">
                  <Phone className="w-4 h-4 text-ink-muted shrink-0" /> {user.phone}
                </div>
              )}
            </dl>
          </div>
        </div>

        {/* Right column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Profile update */}
          <div className="card p-6">
            <SectionHeader title="Profile" />
            <p className="text-xs text-ink-muted mb-4 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" /> Update your name and contact details.
            </p>
            <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Full name</label>
                <input
                  value={profile.name}
                  onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                  className={inputCls}
                  required
                  maxLength={150}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Email</label>
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                  className={inputCls}
                  maxLength={150}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Phone</label>
                <input
                  value={profile.phone}
                  onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                  className={inputCls}
                  maxLength={15}
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button size="sm" type="submit" loading={savingProfile}>Save profile</Button>
              </div>
            </form>
          </div>

          {/* Password update */}
          <div className="card p-6">
            <SectionHeader title="Password" />
            <p className="text-xs text-ink-muted mb-4 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Changing your password logs you out of every other device.
            </p>
            <form onSubmit={savePw} className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">New password</label>
                <input
                  type="password"
                  value={pw.newPassword}
                  onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))}
                  className={inputCls}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Confirm new password</label>
                <input
                  type="password"
                  value={pw.confirmPassword}
                  onChange={(e) => setPw((p) => ({ ...p, confirmPassword: e.target.value }))}
                  className={inputCls}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button size="sm" type="submit" loading={savingPw}>Change password</Button>
              </div>
            </form>
          </div>

          <DirectoryPasswordCard />

          {/* Hero backgrounds moved to their own page — they were
              undiscoverable buried below the profile/password forms. */}
          <div className="card p-6">
            <SectionHeader
              title="Hero Banner Image"
              action={<Link to="/admin/hero-banner" className="text-sm text-admin hover:underline">Open manager</Link>}
            />
            <p className="text-xs text-ink-muted flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              Change the homepage hero background images.
            </p>
          </div>

          {/* Master data shortcuts */}
          <div className="card p-6">
            <SectionHeader
              title="Platform master data"
              action={<Link to="/admin/master" className="text-sm text-admin hover:underline">Open manager</Link>}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              {MASTER_LINKS.map((m) => (
                <Link key={m.label} to="/admin/master" className="rounded-xl border border-line p-4 hover:border-ink/15 hover:bg-surface-muted transition">
                  <m.icon className="w-5 h-5 text-admin" />
                  <div className="mt-2 font-medium text-sm text-ink">{m.label}</div>
                  <div className="text-xs text-ink-muted">{m.desc}</div>
                </Link>
              ))}
            </div>
          </div>

          {/* Your permissions */}
          <div className="card p-6">
            <SectionHeader title="Your permissions" />
            <p className="text-sm text-ink-secondary mb-4">
              Capabilities granted to your role. Access to each admin page is gated by these.
            </p>
            {permissions.length === 0 ? (
              <p className="text-sm text-ink-muted">No admin permissions assigned.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {[...permissions].sort().map((p) => (
                  <span key={p} className="inline-flex items-center gap-1 rounded-lg bg-surface-muted border border-line px-2.5 py-1 text-xs font-medium text-ink-secondary">
                    <Database className="w-3 h-3 text-ink-muted" /> {p}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

