import { Link } from "react-router-dom";
import { X, Layers } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useCompareStore } from "../../store/useCompareStore";
import { useAllProperties, useAllProjects } from "../../hooks/useProperties";
import { formatRange } from "../../lib/format";

export default function CompareBar() {
  const { ids, remove, clear } = useCompareStore();
  const props = useAllProperties();
  const projects = useAllProjects();
  const pool = [...props, ...projects];
  const items = ids.map((id) => pool.find((p) => p.id === id)).filter(Boolean);
  return (
    <AnimatePresence>
      {items.length > 0 && (
        <motion.div
          initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 100, opacity: 0 }}
          className="fixed left-1/2 -translate-x-1/2 bottom-20 lg:bottom-6 z-40 w-[calc(100%-1rem)] max-w-3xl"
        >
          <div className="bg-white border border-line shadow-pop rounded-2xl p-3 flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-sm font-semibold text-ink px-2">
              <Layers className="w-4 h-4 text-brand" /> Compare
            </div>
            <div className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar">
              {items.map((p) => (
                <div key={p.id} className="flex items-center gap-2 border border-line rounded-lg pl-1 pr-2 py-1 min-w-0">
                  <img src={p.images?.[0]} alt={p.title} className="w-8 h-8 rounded object-cover" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate max-w-[100px]">{p.title}</div>
                    <div className="text-[10px] text-ink-muted">{formatRange(p.priceMin, p.priceMax)}</div>
                  </div>
                  <button onClick={() => remove(p.id)} className="p-0.5 hover:bg-surface-muted rounded"><X className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
            <button onClick={clear} className="text-xs text-ink-muted hover:text-ink px-2 hidden sm:block">Clear</button>
            <Link to="/compare" className="btn-primary btn-sm">Compare ({items.length})</Link>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
