import Skeleton from "../common/Skeleton";

export default function PropertyCardSkeleton({ horizontal = false }) {
  if (horizontal) {
    return (
      <div className="card overflow-hidden">
        <div className="flex flex-col sm:flex-row">
          <Skeleton className="aspect-[16/11] sm:aspect-auto sm:h-auto sm:w-[280px] md:w-[320px] lg:w-[340px] rounded-none shrink-0" />
          <div className="flex flex-1 flex-col gap-2 p-5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
            <div className="flex gap-3 pt-2">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-3 w-full mt-2" />
            <Skeleton className="h-3 w-4/5" />
            <div className="mt-auto flex gap-2 pt-4">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-28" />
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="card overflow-hidden">
      <Skeleton className="aspect-[16/10] rounded-none" />
      <div className="p-4 space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-3 w-2/3" />
        <div className="flex gap-2 pt-2">
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-3 w-16 ml-auto" />
        </div>
        <div className="flex gap-2 pt-3">
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>
    </div>
  );
}
