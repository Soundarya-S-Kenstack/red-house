import PropertyCard from "./PropertyCard";
import PropertyCardSkeleton from "./PropertyCardSkeleton";
import EmptyState from "../common/EmptyState";

export default function PropertyGrid({
  items,
  loading,
  skeletonCount = 6,
  cols = "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
  variant = "vertical",
  empty,
}) {
  const listMode = variant === "horizontal";
  const wrapperClass = listMode ? "flex flex-col gap-4" : `grid gap-5 ${cols}`;

  if (loading) {
    return (
      <div className={wrapperClass}>
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <PropertyCardSkeleton key={i} horizontal={listMode} />
        ))}
      </div>
    );
  }
  if (!items?.length)
    return (
      empty || (
        <EmptyState
          title="No properties match your filters"
          description="Try clearing some filters or exploring another city."
        />
      )
    );
  return (
    <div className={wrapperClass}>
      {items.map((p) => (
        <PropertyCard key={p.id} property={p} variant={variant} />
      ))}
    </div>
  );
}
