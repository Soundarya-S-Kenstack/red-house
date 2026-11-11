import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import Modal from "./Modal";
import Button from "./Button";

/**
 * Replacement for window.confirm() — the native dialog can't be styled, blocks
 * the whole tab, and is suppressed outright in some embedded browsers, which
 * silently turned "delete" into a no-op.
 *
 * `onConfirm` may return a promise; the confirm button shows a spinner until
 * it settles and the dialog closes only on success, so a failed request leaves
 * the dialog open with the error toast visible behind it.
 */
export default function ConfirmDialog({
  open,
  title = "Are you sure?",
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={busy ? () => {} : onClose} title={title} size="sm">
      <div className="flex gap-3">
        {tone === "danger" && (
          <div className="shrink-0 h-10 w-10 rounded-full bg-red-50 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5 text-danger" />
          </div>
        )}
        <p className="text-sm text-ink-secondary leading-relaxed pt-1.5">{message}</p>
      </div>
      <div className="flex justify-end gap-2 pt-5">
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button type="button" variant={tone === "danger" ? "danger" : "primary"} onClick={confirm} loading={busy}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
