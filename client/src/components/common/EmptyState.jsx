import { SearchX } from "lucide-react";

export default function EmptyState({ icon, title = "Nothing here yet", description, action }) {
  return (
    <div className="text-center py-12 px-4">
      <div className="mx-auto w-14 h-14 rounded-full bg-surface-muted flex items-center justify-center text-ink-secondary">
        {icon || <SearchX className="w-7 h-7" />}
      </div>
      <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 text-sm text-ink-secondary max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
