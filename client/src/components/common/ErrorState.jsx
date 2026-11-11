import { RefreshCw, WifiOff } from "lucide-react";
import Button from "./Button";

/**
 * Shown when a read fails, so an outage is distinguishable from "no results".
 * Previously every failed fetch fell through to an empty state that told users
 * to clear filters they hadn't set, with no way to try again.
 */
export default function ErrorState({
  title = "Couldn't load this",
  description = "Something went wrong reaching our servers. Check your connection and try again.",
  onRetry,
  compact = false,
}) {
  return (
    <div className={compact ? "text-center py-8 px-4" : "text-center py-12 px-4"}>
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-danger">
        <WifiOff className="h-7 w-7" />
      </div>
      <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-ink-secondary">{description}</p>
      {onRetry && (
        <div className="mt-5">
          <Button variant="outline" onClick={onRetry} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
