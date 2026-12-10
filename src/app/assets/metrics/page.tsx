import "server-only";
import Link from "next/link";
import Breadcrumb from "@/components/Breadcrumb";
import FixedAssetAnalyticsDashboard from "@/components/dashboard/fixed-asset-analytics/FixedAssetAnalyticsDashboard";
import AssetOperationalMetrics from "@/components/dashboard/AssetOperationalMetrics";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { parseFixedAssetAnalyticsFilters } from "@/lib/fixed-asset-analytics/contract";
import { getOrganizationContext } from "@/lib/organization-context";
import { getFixedAssetContext } from "@/lib/fixed-asset-api";
import { getOperationalAssetMetrics } from "@/lib/fixed-asset-metrics";
import { notFound, redirect } from "next/navigation";
import type { AuthUser } from "@/lib/api-auth";

export const metadata = { title: "Asset Metrics" };

export default async function AssetMetricsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isFeatureEnabled("fixedAssetRegister")) notFound();
  const filters = parseFixedAssetAnalyticsFilters(await searchParams);

  let ctx: Awaited<ReturnType<typeof getOrganizationContext>> = null;
  try {
    ctx = await getOrganizationContext();
  } catch {
    redirect("/login");
  }
  if (!ctx?.userId) redirect("/login");

  const isAdmin = ctx.isAdmin ?? false;
  const canView = isAdmin || ctx.permissions.has("asset:view");
  let metrics = null;
  if (canView) {
    try {
      const user = {
        id: ctx.userId,
        isAdmin,
        organizationId: ctx.organization?.id ?? "",
      } as AuthUser;
      const fixedCtx = await getFixedAssetContext(user);
      metrics = await getOperationalAssetMetrics(fixedCtx);
    } catch {
      metrics = null;
    }
  }

  return (
    <main className="dashboard-modern-text space-y-6">
      <Breadcrumb
        options={[
          { label: "Assets", href: "/assets" },
          { label: "Asset Metrics", href: "/assets/metrics", current: true },
        ]}
      />
      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Asset Metrics
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Live KPIs computed from the asset register (no mock data). Click a
            card to drill into the register.
          </p>
        </div>
        <Link
          href="/assets"
          className="text-primary text-sm underline underline-offset-4"
        >
          Open asset register
        </Link>
      </header>

      {canView ? (
        <>
          {metrics ? (
            <AssetOperationalMetrics metrics={metrics} />
          ) : (
            <div className="border-border bg-card text-muted-foreground rounded-xl border p-6 text-sm">
              Metrics unavailable.
            </div>
          )}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">
                Condition & review analytics
              </h2>
              <p className="text-muted-foreground text-sm">
                Distribution, review timeline, and data quality from register
                fields.
              </p>
            </div>
            <FixedAssetAnalyticsDashboard initialFilters={filters} />
          </section>
        </>
      ) : (
        <div className="border-border bg-card rounded-xl border p-6">
          <h2 className="text-lg font-semibold">Access restricted</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            You need the <code>asset:view</code> permission to view asset
            metrics.
          </p>
        </div>
      )}
    </main>
  );
}
