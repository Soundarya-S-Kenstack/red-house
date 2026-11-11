import { useState } from "react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { useUiStore } from "../../store/useUiStore";
import { useAuthStore } from "../../store/useAuthStore";
import { api, ApiError } from "../../lib/api";

export default function SignupModal() {
  const open = useUiStore((s) => s.signupOpen);
  const close = useUiStore((s) => s.closeSignup);
  const openLogin = useUiStore((s) => s.openLogin);
  const login = useAuthStore((s) => s.login);
  const toast = useUiStore((s) => s.showToast);
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "" });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const submit = async () => {
    if (!f.name || !f.email || !f.phone || !f.password) return toast("Fill all fields", "warning");
    if (!/^[6-9]\d{9}$/.test(f.phone)) return toast("Enter valid Indian phone", "warning");
    if (f.password.length < 6) return toast("Password must be at least 6 characters", "warning");
    setBusy(true);
    try {
      const res = await api.post("/auth/register", {
        name: f.name,
        email: f.email,
        phone: f.phone,
        password: f.password,
      }, { auth: false });
      login(res.user, res.access_token);
      toast("Account created!", "success");
      close();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Sign up failed", "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title="Create your Red House account" size="sm">
      <div className="space-y-3">
        <Input label="Full name" value={f.name} onChange={(e) => set("name", e.target.value)} />
        <Input label="Email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
        <Input label="Phone" prefix={<span className="text-sm text-ink-muted">+91</span>} value={f.phone} onChange={(e) => set("phone", e.target.value.replace(/\D/g,"").slice(0,10))} />
        <Input label="Password" type="password" value={f.password} onChange={(e) => set("password", e.target.value)} />
        <Button className="w-full" onClick={submit} disabled={busy}>Create account</Button>
        <div className="text-sm text-center text-ink-secondary">Have an account? <button className="text-brand font-medium hover:underline" onClick={openLogin}>Login</button></div>
      </div>
    </Modal>
  );
}
