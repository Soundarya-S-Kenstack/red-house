import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import Button from "../common/Button";
import { SectionHeader } from "./ui";
import { adminApi } from "../../lib/adminApi";
import { useUiStore } from "../../store/useUiStore";

/** Sets the shared password visitors need to open the Channel Partner Directory. */
export default function DirectoryPasswordCard() {
  const toast = useUiStore((s) => s.showToast);
  const [configured, setConfigured] = useState(null);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { adminApi.directoryPassword().then((r) => setConfigured(r.configured)).catch(() => {}); }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.saveDirectoryPassword(password);
      setConfigured(true);
      setPassword("");
      toast("Directory password saved", "success");
    } catch (err) {
      toast(err.message || "Could not save the password", "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card p-6">
      <SectionHeader title="Channel Partner Directory password" />
      <p className="mb-4 flex items-center gap-1.5 text-xs text-ink-muted">
        <Lock className="h-3.5 w-3.5 shrink-0" />
        {configured === false
          ? "No password set yet, so the directory is closed to everyone except Super Admins."
          : "Visitors need this password to open the directory. Changing it asks everyone for the new one."}
      </p>
      <form onSubmit={save} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="directory-password" className="mb-1.5 block text-xs font-semibold text-ink-secondary">{configured ? "New password" : "Password"}</label>
          <input
            id="directory-password" type="text" value={password} onChange={(e) => setPassword(e.target.value)}
            required minLength={6} maxLength={72} autoComplete="off"
            className="w-full rounded-lg border-line text-sm focus:border-admin focus:ring-admin"
          />
        </div>
        <Button size="sm" type="submit" loading={saving}>Save</Button>
      </form>
    </div>
  );
}
