import {
  Boxes,
  Building2,
  CircleCheck,
  ClipboardCheck,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import MetricCard, { type MetricCardVariant } from "@/components/MetricCard";
import type { FixedAssetAnalyticsKpi } from "@/lib/fixed-asset-analytics/contract";

const icons: Record<string, LucideIcon> = {
  "total-assets": Boxes,
  "department-coverage": Building2,
  "reviewed-12m": ClipboardCheck,
  "good-condition": CircleCheck,
  "needs-review": TriangleAlert,
};

const variantMap: Record<FixedAssetAnalyticsKpi["variant"], MetricCardVariant> =
  {
    brass: "default",
    navy: "default",
    success: "default",
    warning: "warning",
    destructive: "destructive",
  };

interface FixedAssetKpiCardProps {
  kpi: FixedAssetAnalyticsKpi;
}

export default function FixedAssetKpiCard({ kpi }: FixedAssetKpiCardProps) {
  const Icon = icons[kpi.id] ?? Boxes;
  const hasTrend = typeof kpi.trend === "number" && Number.isFinite(kpi.trend);
  const trendValue = kpi.trend ?? 0;
  const display =
    kpi.unit === "percent"
      ? `${kpi.value.toLocaleString()}%`
      : kpi.value.toLocaleString();

  return (
    <MetricCard
      href={kpi.href}
      title={kpi.label}
      value={display}
      icon={Icon}
      variant={variantMap[kpi.variant]}
      titleAttr={kpi.hint}
      ariaLabel={`${kpi.label}: ${display}`}
      trend={
        hasTrend
          ? {
              value: Number(trendValue.toFixed(1)),
              positiveIsGood: kpi.positiveIsGood,
              suffix: "%",
            }
          : undefined
      }
    />
  );
}
