import EmptyState from "./EmptyState";
import ErrorState from "./ErrorState";
import Skeleton from "./Skeleton";

/**
 * Renders the right thing for a list: skeletons while loading, an error with a
 * retry when the fetch failed, an empty state when there genuinely are no
 * results, and the children otherwise.
 *
 * The pages using this previously rendered EmptyState in all three cases, so
 * the first paint always read "No products match — try clearing filters" even
 * though nothing was filtered and nothing had loaded yet.
 */
export default function ResultsState({
  loading,
  error,
  onRetry,
  isEmpty,
  skeletonCount = 8,
  skeletonClassName = "h-56 w-full rounded-xl",
  gridClassName = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4",
  emptyTitle = "Nothing found",
  emptyDescription,
  emptyAction,
  errorTitle,
  errorDescription,
  children,
}) {
  if (loading) {
    return (
      <div className={gridClassName} aria-busy="true" aria-live="polite">
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <Skeleton key={i} className={skeletonClassName} />
        ))}
      </div>
    );
  }

  if (error) {
    return <ErrorState title={errorTitle} description={errorDescription} onRetry={onRetry} />;
  }

  if (isEmpty) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return children;
}
