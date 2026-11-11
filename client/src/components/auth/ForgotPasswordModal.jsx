import { useState } from "react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { useUiStore } from "../../store/useUiStore";
import { api, ApiError } from "../../lib/api";

/**
 * Forgot Password flow: request a reset token (email or phone), then set a
 * new password with it. No real email/SMS gateway is wired up, so in
 * APP_DEBUG mode the backend echoes the token back — shown here inline so
 * the flow is testable end to end without a mail server.
 */
export default function ForgotPasswordModal() {
  const open = useUiStore((s) => s.forgotPasswordOpen);
  const close = useUiStore((s) => s.closeForgotPassword);
  const openLogin = useUiStore((s) => s.openLogin);
  const toast = useUiStore((s) => s.showToast);

  const [identifier, setIdentifier] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [debugToken, setDebugToken] = useState(null);

  const reset = () => { setIdentifier(""); setToken(""); setPassword(""); setSent(false); setDebugToken(null); };

  const requestReset = async () => {
    if (!identifier) return toast("Enter your email or phone", "warning");
    setBusy(true);
    try {
      const res = await api.post("/auth/forgot-password", { identifier }, { auth: false });
      setSent(true);
      setDebugToken(res.debug_token || null);
      toast(res.debug_token ? "Reset token generated (dev mode, shown below)" : "If that account exists, a reset link has been sent", "info");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not process request", "danger");
    } finally {
      setBusy(false);
    }
  };

  const doReset = async () => {
    if (!token || !password) return toast("Enter the token and a new password", "warning");
    setBusy(true);
    try {
      await api.post("/auth/reset-password", { token, password }, { auth: false });
      toast("Password reset. Please log in.", "success");
      reset();
      close();
      openLogin();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Reset failed", "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => { close(); reset(); }} title="Reset your password" size="sm">
      {!sent ? (
        <div className="space-y-3">
          <Input label="Email or phone" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@email.com or phone" />
          <Button className="w-full" onClick={requestReset} disabled={busy}>Send reset link</Button>
        </div>
      ) : (
        <div className="space-y-3">
          {debugToken && (
            <p className="text-xs text-ink-muted break-all bg-surface-muted rounded-lg p-2">
              Dev mode — no email server configured. Reset token: <span className="font-mono">{debugToken}</span>
            </p>
          )}
          <Input label="Reset token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste the token" />
          <Input label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
          <Button className="w-full" onClick={doReset} disabled={busy}>Reset password</Button>
        </div>
      )}
      <div className="mt-4 text-sm text-center text-ink-secondary">
        <button className="text-brand font-medium hover:underline" onClick={() => { reset(); close(); openLogin(); }}>Back to login</button>
      </div>
    </Modal>
  );
}
