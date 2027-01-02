import { MetricCardSkeleton } from "@/components/MetricCard";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function FixedAssetAnalyticsSkeleton() {
  return (
    <div
      className="space-y-2 xl:flex xl:h-full xl:min-h-0 xl:flex-col xl:space-y-2 xl:overflow-hidden"
      aria-busy="true"
      aria-label="Loading fixed asset analytics"
    >
      <div className="border-border bg-card flex h-10 shrink-0 items-center gap-2 rounded-lg border px-3">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-7 w-28" />
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <MetricCardSkeleton key={index} withSubtitle={false} />
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 lg:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Card key={index} className="flex min-h-0 flex-col">
            <CardHeader className="px-3 py-2">
              <Skeleton className="h-3 w-36" />
            </CardHeader>
            <CardContent className="min-h-0 flex-1 px-2.5 pt-0 pb-2.5">
              <Skeleton className="h-full min-h-24 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
