import {
  Building2,
  CircleCheck,
  ClipboardCheck,
  DoorOpen,
  House,
  Inbox,
  LogOut,
  UserCheck,
  Users,
  UserX,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import MetricCard, { type MetricCardVariant } from "@/components/MetricCard";
import type { HouseAnalyticsKpi } from "@/lib/house-analytics/contract";
import { cn } from "@/lib/utils";
import MiniSparkline from "./MiniSparkline";

const icons: Record<string, LucideIcon> = {
  "total-houses": Building2,
  "free-houses": DoorOpen,
  "occupied-houses": House,
  "awaiting-inspection": ClipboardCheck,
  "inactive-houses": Wrench,
  requests: Inbox,
  "queue-ready": UserCheck,
  "not-eligible": UserX,
  "no-house-available": Users,
  "allocated-month": CircleCheck,
  "released-month": LogOut,
  "total-employees": Users,
};

const variantMap: Record<HouseAnalyticsKpi["variant"], MetricCardVariant> = {
  brass: "brass",
  navy: "info",
  warning: "warning",
  destructive: "destructive",
  success: "success",
};

interface KpiCardProps {
  kpi: HouseAnalyticsKpi;
  featured?: boolean;
  onSpotlight?: () => void;
  onRelease?: () => void;
}

export default function KpiCard({
  kpi,
  featured = false,
  onSpotlight,
  onRelease,
}: KpiCardProps) {
  const Icon = icons[kpi.id] ?? Building2;
  const hasTrend = typeof kpi.trend === "number" && Number.isFinite(kpi.trend);
  const trendValue = kpi.trend ?? 0;
  const positive = kpi.positiveIsGood ? trendValue >= 0 : trendValue <= 0;
  const displayValue =
    kpi.unit === "percent"
      ? `${kpi.value.toLocaleString()}%`
      : kpi.value.toLocaleString();

  return (
    <MetricCard
      href={kpi.href}
      title={kpi.label}
      value={displayValue}
      icon={Icon}
      variant={variantMap[kpi.variant]}
      featured={featured}
      titleAttr={kpi.hint}
      ariaLabel={`${kpi.label}: ${displayValue}`}
      onPointerEnter={onSpotlight}
      onFocus={onSpotlight}
      onBlur={onRelease}
      trend={
        hasTrend
          ? {
              value: Number(trendValue.toFixed(0)),
              positiveIsGood: kpi.positiveIsGood,
              suffix: "%",
            }
          : undefined
      }
      badge={!hasTrend ? "Baseline" : undefined}
      footer={
        <MiniSparkline
          values={kpi.sparkline}
          positive={positive}
          className={cn(
            "h-3.5 w-full",
            positive ? "text-emerald-600" : "text-rose-600",
          )}
        />
      }
    />
  );
}
