import { useState } from "react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import { api } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { REPORT_REASONS } from "./reportReasons";

export default function ReportShortModal({ short, onClose }) {
  const toast = useUiStore((s) => s.showToast);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post(`/shorts/${short.id}/report`, { reason, description });
      toast(res.alreadyReported ? "You have already reported this short" : "Thank you. Our team will review it.", "success");
      onClose();
    } catch (err) {
      toast(err.message, "danger");
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Report this short" size="sm">
      <form onSubmit={submit} className="space-y-3">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm text-ink-secondary">What is wrong with it?</legend>
          {Object.entries(REPORT_REASONS).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2.5 text-sm text-ink">
              <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} /> {label}
            </label>
          ))}
        </fieldset>
        <textarea
          value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3}
          aria-label="Details (optional)" placeholder="Details (optional)" className="w-full rounded-lg border border-line-strong text-sm"
        />
        <Button type="submit" variant="danger" disabled={!reason} loading={busy} className="w-full justify-center">Send report</Button>
      </form>
    </Modal>
  );
}
