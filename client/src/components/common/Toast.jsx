import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { useUiStore } from "../../store/useUiStore";
import { cn } from "../../lib/cn";

const icons = { success: CheckCircle2, info: Info, warning: TriangleAlert, danger: TriangleAlert };
const tones = {
  success: "bg-green-600",
  info: "bg-brand",
  warning: "bg-amber-600",
  danger: "bg-red-600",
};

// Errors stay until dismissed — they usually need the user to act on them,
// and a 3.2s window is not enough to read and react.
const DURATIONS = { success: 3200, info: 3200, warning: 5000, danger: null };

function ToastItem({ toast }) {
  const dismiss = useUiStore((s) => s.dismissToast);
  const Icon = icons[toast.tone] || Info;
  const duration = DURATIONS[toast.tone] ?? 3200;

  useEffect(() => {
    if (duration === null) return;
    const t = setTimeout(() => dismiss(toast.id), duration);
    return () => clearTimeout(t);
  }, [toast.id, duration, dismiss]);

  return (
    <motion.div
      layout
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 10, opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.18 }}
    >
      <div className={cn("flex items-center gap-3 text-white px-4 py-2.5 rounded-lg shadow-pop", tones[toast.tone] || tones.info)}>
        <Icon className="w-4 h-4 shrink-0" />
        <span className="text-sm">{toast.message}</span>
        <button
          onClick={() => dismiss(toast.id)}
          aria-label="Dismiss notification"
          className="-mr-1 ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded opacity-80 hover:opacity-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}

export default function Toast() {
  const toasts = useUiStore((s) => s.toasts);
  return (
    // aria-live so screen readers announce feedback — several flows use toasts
    // as their only success/failure channel.
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 flex-col items-center gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto">
            <ToastItem toast={t} />
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
}
