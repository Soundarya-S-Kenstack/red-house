import { useId } from "react";
import { cn } from "../../lib/cn";
import Dropdown from "./Dropdown";

/**
 * Labelled form select. Renders the custom <Dropdown> listbox instead of a
 * native <select>; the props and the `onChange(e)` → `e.target.value`
 * contract are unchanged, so every existing caller keeps working.
 */
export default function Select({
  label, options = [], error, hint, hintLang, className, wrapperClassName, id,
  value, onChange, name, disabled, placeholder,
}) {
  // Stable id — see the note in Input.jsx; the same Math.random() bug applied.
  const autoId = useId();
  const iid = id || autoId;
  const labelId = `${iid}-label`;
  return (
    <div className={cn("w-full", wrapperClassName)}>
      {label && <label id={labelId} htmlFor={iid} className="mb-1 block text-sm font-medium text-ink">{label}</label>}
      <Dropdown
        id={iid}
        options={options}
        value={value}
        onChange={onChange}
        name={name}
        disabled={disabled}
        placeholder={placeholder}
        invalid={!!error}
        aria-labelledby={label ? `${labelId} ${iid}` : undefined}
        triggerClassName={className}
      />
      {error ? (
        <p className="mt-1 text-xs text-danger">{error}</p>
      ) : (
        // Subtitle under the control — used for the Tamil name of the selected
        // option.
        hint && <p className="mt-1 truncate text-xs text-ink-muted" lang={hintLang}>{hint}</p>
      )}
    </div>
  );
}
