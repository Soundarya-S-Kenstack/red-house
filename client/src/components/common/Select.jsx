import { forwardRef, useId } from "react";
import { cn } from "../../lib/cn";
import { ChevronDown } from "lucide-react";

const Select = forwardRef(function Select(
  { label, options = [], error, hint, hintLang, className, wrapperClassName, id, ...rest },
  ref
) {
  // Stable id — see the note in Input.jsx; the same Math.random() bug applied.
  const autoId = useId();
  const iid = id || autoId;
  return (
    <div className={cn("w-full", wrapperClassName)}>
      {label && <label htmlFor={iid} className="block text-sm font-medium text-ink mb-1">{label}</label>}
      <div className={cn(
        "relative border border-line-strong rounded-lg bg-white focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/30 hover:border-ink-muted transition",
        error && "border-danger"
      )}>
        <select
          ref={ref}
          id={iid}
          className={cn("appearance-none bg-transparent w-full px-3 py-2 pr-9 text-sm text-ink outline-none border-0 focus:ring-0", className)}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value ?? o} value={o.value ?? o}>
              {o.label ?? o}
            </option>
          ))}
        </select>
        <ChevronDown className="w-4 h-4 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>
      {error ? (
        <p className="mt-1 text-xs text-danger">{error}</p>
      ) : (
        // Subtitle under the control — used for the Tamil name of the selected
        // option, which cannot live inside a native <option> without widening
        // the control past its fixed layout width.
        hint && <p className="mt-1 text-xs text-ink-muted truncate" lang={hintLang}>{hint}</p>
      )}
    </div>
  );
});

export default Select;
