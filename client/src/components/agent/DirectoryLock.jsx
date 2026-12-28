import { useState } from "react";
import { Lock } from "lucide-react";
import Button from "../common/Button";
import Input from "../common/Input";

/** Password screen in front of the Channel Partner Directory. */
export default function DirectoryLock({ onUnlock }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!password) { setError("Enter the password"); return; }
    setBusy(true);
    setError("");
    try {
      await onUnlock(password);
    } catch (err) {
      setError(err?.message || "Could not check the password");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mx-auto max-w-sm space-y-4 p-6 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-light text-brand"><Lock className="h-6 w-6" /></span>
      <div>
        <h1 className="text-xl font-bold text-ink">Channel Partner Directory</h1>
        <p className="mt-1 text-sm text-ink-secondary">Enter the password to continue.</p>
      </div>
      <div className="text-left">
        <Input
          label="Password" type="password" autoComplete="off" autoFocus
          value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} error={error || undefined}
        />
      </div>
      <Button type="submit" className="w-full" loading={busy}>Open directory</Button>
    </form>
  );
}
