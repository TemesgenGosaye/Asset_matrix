import "server-only";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  ClipboardCheck,
  DollarSign,
  MapPin,
  Package,
  UserX,
  Wrench,
} from "lucide-react";
import MetricCard from "@/components/MetricCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { OperationalMetrics } from "@/lib/fixed-asset-metrics";

function Empty({ label }: { label: string }) {
  return (
    <p className="text-muted-foreground py-6 text-center text-sm">{label}</p>
  );
}

export default function AssetOperationalMetrics({
  metrics,
}: {
  metrics: OperationalMetrics;
}) {
  const money =
    metrics.totalAcquisitionCost == null
      ? "—"
      : new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        }).format(metrics.totalAcquisitionCost);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          title="Total assets"
          value={metrics.total.toLocaleString()}
          icon={Package}
          variant="brass"
          href="/assets"
        />
        <MetricCard
          title="Assigned"
          value={metrics.assigned.toLocaleString()}
          icon={ClipboardCheck}
          variant="navy"
          subtitle={`${metrics.unassigned.toLocaleString()} unassigned`}
          href="/assets?groupBy=none"
        />
        <MetricCard
          title="Acquisition cost"
          value={money}
          icon={DollarSign}
          variant="success"
          subtitle={
            metrics.totalAcquisitionCost == null
              ? "No cost data recorded"
              : "Recorded purchase price total"
          }
        />
        <MetricCard
          title="Missing location/owner"
          value={(
            metrics.missingLocation + metrics.missingOwner
          ).toLocaleString()}
          icon={UserX}
          variant={
            metrics.missingLocation + metrics.missingOwner > 0
              ? "warning"
              : "default"
          }
          subtitle={`${metrics.missingLocation} no location · ${metrics.missingOwner} unassigned`}
          href="/assets?missingProperty=false"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          title="Warranty expiring (30d)"
          value={metrics.warrantyExpiring30}
          icon={CalendarClock}
          variant={metrics.warrantyExpiring30 > 0 ? "warning" : "default"}
        />
        <MetricCard
          title="Warranty expiring (60d)"
          value={metrics.warrantyExpiring60}
          icon={CalendarClock}
          variant={metrics.warrantyExpiring60 > 0 ? "warning" : "default"}
        />
        <MetricCard
          title="Warranty expiring (90d)"
          value={metrics.warrantyExpiring90}
          icon={CalendarClock}
          variant={metrics.warrantyExpiring90 > 0 ? "warning" : "default"}
        />
        <MetricCard
          title="Checkout activity (30d)"
          value={metrics.checkoutReturned30d}
          icon={ClipboardCheck}
          variant="navy"
          subtitle={`${metrics.checkoutActive} currently checked out`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">By status</CardTitle>
          </CardHeader>
          <CardContent>
            {metrics.byStatus.length === 0 ? (
              <Empty label="No status data yet." />
            ) : (
              <div className="space-y-2">
                {metrics.byStatus.map((s) => (
                  <Link
                    key={s.name}
                    href={`/assets?condition=${encodeURIComponent(s.name)}`}
                    className="hover:bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <span className="flex items-center gap-2 text-sm">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor:
                            s.color && /^#[0-9a-fA-F]{6}$/.test(s.color)
                              ? s.color
                              : "hsl(var(--muted-foreground))",
                        }}
                      />
                      {s.name}
                    </span>
                    <span className="font-mono text-sm tabular-nums">
                      {s.count}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">By category (top 10)</CardTitle>
          </CardHeader>
          <CardContent>
            {metrics.byCategory.length === 0 ? (
              <Empty label="No category data yet." />
            ) : (
              <div className="space-y-2">
                {metrics.byCategory.map((s) => (
                  <Link
                    key={s.name}
                    href={`/assets?categoryCode=${encodeURIComponent(s.name === "Uncategorized" ? "" : s.name)}`}
                    className="hover:bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <span className="text-sm">{s.name}</span>
                    <span className="font-mono text-sm tabular-nums">
                      {s.count}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">By location (top 10)</CardTitle>
          </CardHeader>
          <CardContent>
            {metrics.byLocation.length === 0 ? (
              <Empty label="No location data yet." />
            ) : (
              <div className="space-y-2">
                {metrics.byLocation.map((s) => (
                  <div
                    key={s.name}
                    className="flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <span className="flex items-center gap-2 text-sm">
                      <MapPin className="text-muted-foreground h-3.5 w-3.5" />
                      {s.name}
                    </span>
                    <span className="font-mono text-sm tabular-nums">
                      {s.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Maintenance & age</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border p-3">
                <div className="text-muted-foreground flex items-center gap-1 text-xs">
                  <Wrench className="h-3.5 w-3.5" />
                  Due (30d)
                </div>
                <div className="text-2xl font-semibold tabular-nums">
                  {metrics.maintenanceDue}
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-muted-foreground flex items-center gap-1 text-xs">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Overdue
                </div>
                <div className="text-2xl font-semibold tabular-nums">
                  {metrics.maintenanceOverdue}
                </div>
              </div>
            </div>
            {metrics.ageBuckets.length === 0 ? (
              <Empty label="No purchase-date data for age distribution." />
            ) : (
              <div className="space-y-2">
                {metrics.ageBuckets.map((b) => (
                  <div
                    key={b.label}
                    className="flex items-center justify-between text-sm"
                  >
                    <span>{b.label}</span>
                    <span className="font-mono tabular-nums">{b.count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Recent asset changes (audit log)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {metrics.recentChanges.length === 0 ? (
            <Empty label="No audit entries yet." />
          ) : (
            <div className="space-y-2">
              {metrics.recentChanges.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-medium">{r.action}</span>{" "}
                    <span className="text-muted-foreground">
                      · {r.entity}
                      {r.entityId ? ` · ${r.entityId.slice(0, 8)}` : ""}
                    </span>
                  </div>
                  <div className="text-muted-foreground text-xs tabular-nums">
                    {new Date(r.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
