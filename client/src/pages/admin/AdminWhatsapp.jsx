import { useEffect, useState } from "react";
import { BellRing, MessageCircle, Send, ShieldCheck } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { useUiStore } from "../../store/useUiStore";
import Button from "../../components/common/Button";
import Dropdown from "../../components/common/Dropdown";
import { PageHeader } from "../../components/admin/ui";

/**
 * Bulky Watzup gateway settings. Powers the automatic share-link message sent
 * to a channel partner after they publish, and the 5-day expiry reminder.
 *
 * The stored API secret is never returned by the API — only a masked hint —
 * so the field starts blank and an empty submit keeps the existing secret.
 */

const inputCls = "w-full rounded-lg border-line focus:border-admin focus:ring-admin text-sm";

export default function AdminWhatsapp() {
  const [cfg, setCfg] = useState(undefined);
  const [form, setForm] = useState({ accountId: "", apiSecret: "", baseUrl: "", priority: 2 });
  const [saving, setSaving] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [testing, setTesting] = useState(false);
  const [recipients, setRecipients] = useState("");
  const [savingRecipients, setSavingRecipients] = useState(false);
  const toast = useUiStore((s) => s.showToast);

  const load = () => {
    adminApi.whatsappConfig()
      .then((res) => {
        setCfg(res);
        setRecipients((res?.listingRecipients ?? []).join("\n"));
        setForm({
          accountId: res?.accountId || "",
          apiSecret: "",
          baseUrl: res?.baseUrl || "https://bulky.watzup.in/api/send/whatsapp",
          priority: res?.priority ?? 2,
        });
      })
      .catch(() => setCfg(null));
  };
  useEffect(load, []);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.accountId.trim()) return toast("Account ID is required", "warning");
    if (!cfg?.configured && !form.apiSecret.trim()) {
      return toast("API secret is required for the first save", "warning");
    }
    setSaving(true);
    try {
      const res = await adminApi.saveWhatsappConfig(form);
      setCfg(res);
      setForm((p) => ({ ...p, apiSecret: "" }));
      toast("WhatsApp settings saved", "success");
    } catch (err) {
      toast(err?.message || "Could not save settings", "danger");
    } finally {
      setSaving(false);
    }
  };

  const saveRecipients = async () => {
    setSavingRecipients(true);
    try {
      const res = await adminApi.saveWhatsappRecipients(recipients);
      setRecipients((res?.listingRecipients ?? []).join("\n"));
      toast("Alert numbers saved", "success");
    } catch (err) {
      toast(err?.message || "Could not save numbers", "danger");
    } finally {
      setSavingRecipients(false);
    }
  };

  const sendTest = async () => {
    if (!testPhone.trim()) return toast("Enter a phone number to test", "warning");
    setTesting(true);
    try {
      await adminApi.testWhatsapp(testPhone.trim());
      toast("Test message sent", "success");
    } catch (err) {
      toast(err?.message || "Test failed", "danger");
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="WhatsApp Gateway"
        subtitle="Bulky Watzup credentials used for listing share links and expiry reminders."
      />

      <div className="grid gap-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={save} className="rounded-2xl border border-line bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3 border-b border-line pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">Gateway credentials</h3>
              <p className="text-xs text-ink-secondary">
                From your Bulky Watzup dashboard — Tools → API Keys.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                WhatsApp Account ID <span className="text-danger">*</span>
              </label>
              <input
                value={form.accountId}
                onChange={(e) => set("accountId", e.target.value)}
                className={inputCls}
                placeholder="Account unique ID"
                maxLength={120}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                API Secret {!cfg?.configured && <span className="text-danger">*</span>}
              </label>
              <input
                type="password"
                value={form.apiSecret}
                onChange={(e) => set("apiSecret", e.target.value)}
                className={inputCls}
                placeholder={cfg?.configured ? `Stored (${cfg.secretHint}) — leave blank to keep` : "Paste API secret"}
                maxLength={255}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">Endpoint URL</label>
              <input
                value={form.baseUrl}
                onChange={(e) => set("baseUrl", e.target.value)}
                className={inputCls}
                maxLength={255}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">Priority</label>
              <Dropdown
                value={form.priority}
                onChange={(e) => set("priority", Number(e.target.value))}
                tone="admin"
                aria-label="Priority"
                options={[{ value: 2, label: "Normal queue" }, { value: 1, label: "Send immediately" }]}
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-line pt-4">
            <Button type="submit" size="sm" loading={saving}>Save settings</Button>
          </div>
        </form>

        <div className="rounded-2xl border border-line bg-white p-6 shadow-sm space-y-4 lg:col-start-1">
          <div className="flex items-center gap-3 border-b border-line pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">New listing alerts</h3>
              <p className="text-xs text-ink-secondary">
                Every property, project, product and service posted on the site is sent to these numbers
                as a WhatsApp post with its photo, details and link.
              </p>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">Office numbers (one per line)</label>
            <textarea
              rows={4}
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
              className={`${inputCls} font-mono`}
              placeholder={"9876543210\n9123456780"}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              Channel partners serving the listing's district or city get the same alert automatically, and the
              poster always receives their own copy. Leave empty to stop office alerts.
            </p>
          </div>
          <div className="flex justify-end border-t border-line pt-4">
            <Button size="sm" loading={savingRecipients} onClick={saveRecipients}>Save numbers</Button>
          </div>
        </div>

        <div className="space-y-6 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className={`h-4 w-4 ${cfg?.configured ? "text-emerald-600" : "text-ink-muted"}`} />
              <h3 className="text-sm font-bold text-ink">Status</h3>
            </div>
            {cfg === undefined ? (
              <p className="text-xs text-ink-muted">Loading…</p>
            ) : cfg?.configured ? (
              <div className="space-y-1.5 text-xs text-ink-secondary">
                {/* Saved credentials aren't proof of delivery — a re-linked
                    WhatsApp gets a new Account ID and every send is rejected. */}
                <p><span className="font-semibold text-emerald-700">Credentials saved</span> · {cfg.provider}</p>
                <p className="text-ink-muted">Use "Send a test" below to confirm messages are delivered.</p>
                <p>Account: <span className="font-mono break-all">{cfg.accountId}</span></p>
                <p>Secret: <span className="font-mono break-all">{cfg.secretHint}</span></p>
              </div>
            ) : (
              <p className="text-xs text-ink-secondary">
                Not configured. Listing share links and expiry reminders will be skipped until credentials are saved.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-ink">Send a test</h3>
            <input
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              className={`${inputCls} mb-3`}
              placeholder="10-digit mobile"
              inputMode="numeric"
            />
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              loading={testing}
              disabled={!cfg?.configured}
              leftIcon={<Send className="h-4 w-4" />}
              onClick={sendTest}
            >
              Send test message
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
