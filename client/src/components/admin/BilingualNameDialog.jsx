import { useState } from "react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import Input from "../common/Input";

/**
 * Add/edit dialog for any master-data row that carries an English name and its
 * Tamil counterpart. Replaces window.prompt(), which could only ever collect a
 * single value — the reason Tamil labels ended up concatenated into the English
 * name ("House வீடு") instead of living in their own column.
 *
 * `onSubmit({ name, nameTa })` may return a promise; the dialog stays open with
 * a spinner until it resolves so validation errors from the API remain visible.
 */
export default function BilingualNameDialog({ open, initialName = "", initialNameTa = "", ...rest }) {
  // Remount whenever the dialog is opened for a different row, so the fields
  // re-seed from the new props. Doing this with a key is what React recommends
  // over syncing props into state inside an effect.
  if (!open) return null;
  return (
    <BilingualNameForm
      key={`${initialName}|${initialNameTa}`}
      open
      initialName={initialName}
      initialNameTa={initialNameTa}
      {...rest}
    />
  );
}

function BilingualNameForm({
  open,
  title,
  initialName = "",
  initialNameTa = "",
  nameLabel = "English name",
  nameTaLabel = "Tamil name",
  submitLabel = "Save",
  onSubmit,
  onClose,
}) {
  const [name, setName] = useState(initialName);
  const [nameTa, setNameTa] = useState(initialNameTa);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onSubmit?.({ name: trimmed, nameTa: nameTa.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={saving ? () => {} : onClose} title={title} size="md">
      <form onSubmit={submit} className="space-y-4">
        <Input
          label={nameLabel}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. House"
          maxLength={100}
          autoFocus
          required
        />
        <Input
          label={nameTaLabel}
          value={nameTa}
          onChange={(e) => setNameTa(e.target.value)}
          placeholder="e.g. வீடு"
          maxLength={150}
          hint="Optional — shown alongside the English name across the site."
          lang="ta"
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving} disabled={!name.trim()}>{submitLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}
