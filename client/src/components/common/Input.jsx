import { forwardRef, useId } from "react";
import { cn } from "../../lib/cn";
import DatePicker from "./DatePicker";

const Input = forwardRef(function Input(
  { label, error, hint, prefix, suffix, className, wrapperClassName, id, ...rest },
  ref
) {
  // Math.random() here generated a NEW id on every render, so the label's
  // htmlFor stopped matching the input on the very next keystroke — breaking
  // label-click focus and screen-reader association.
  const autoId = useId();
  const iid = id || autoId;

  // Date fields use the custom calendar instead of the browser's native
  // picker, which looks different on every OS and can't be styled.
  if (rest.type === "date") {
    const { value, onChange, name, min, max, disabled, placeholder } = rest;
    return (
      <div className={cn("w-full min-w-0", wrapperClassName)}>
        {label && <label id={`${iid}-label`} htmlFor={iid} className="mb-1 block text-sm font-medium text-ink">{label}</label>}
        <DatePicker
          id={iid} value={value} onChange={onChange} name={name} min={min} max={max}
          disabled={disabled} placeholder={placeholder} invalid={!!error}
          aria-labelledby={label ? `${iid}-label ${iid}` : undefined}
        />
        {(hint || error) && (
          <p id={`${iid}-msg`} className={cn("mt-1 text-xs", error ? "text-danger" : "text-ink-muted")}>{error || hint}</p>
        )}
      </div>
    );
  }

  return (
    <div className={cn("w-full min-w-0", wrapperClassName)}>
      {label && <label htmlFor={iid} className="block text-sm font-medium text-ink mb-1">{label}</label>}
      <div className={cn(
        "flex items-center gap-2 border border-line-strong rounded-lg bg-white px-3 py-2 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/30 hover:border-ink-muted transition",
        error && "border-danger focus-within:ring-danger"
      )}>
        {prefix}
        <input
          ref={ref}
          id={iid}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint || error ? `${iid}-msg` : undefined}
          className={cn("min-w-0 w-full flex-1 bg-transparent outline-none text-ink placeholder:text-ink-muted text-sm border-0 p-0 focus:ring-0", className)}
          {...rest}
        />
        {suffix}
      </div>
      {(hint || error) && (
        <p id={`${iid}-msg`} className={cn("mt-1 text-xs", error ? "text-danger" : "text-ink-muted")}>{error || hint}</p>
      )}
    </div>
  );
});

export default Input;
