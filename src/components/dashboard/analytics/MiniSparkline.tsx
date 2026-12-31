import { useId } from "react";
import { cn } from "@/lib/utils";

interface MiniSparklineProps {
  values: readonly number[];
  positive?: boolean;
  className?: string;
}

/**
 * Minimalist area sparkline (Linear / Stripe / Datadog style):
 * crisp 1.5px stroke, subtle vertical fade, and a highlighted current point.
 */
export default function MiniSparkline({
  values,
  positive = true,
  className,
}: MiniSparklineProps) {
  const gradientId = useId();
  if (values.length === 0) return null;

  const width = 100;
  const height = 24;
  const padY = 3;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? width / (values.length - 1) : width;

  const points = values.map((value, index) => ({
    x: Number((index * step).toFixed(2)),
    y: Number(
      (height - padY - ((value - min) / span) * (height - padY * 2)).toFixed(2),
    ),
  }));

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");
  const areaPath = `${linePath} L${points[points.length - 1].x},${height} L${points[0].x},${height} Z`;
  const lastPoint = points[points.length - 1];

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn(
        "h-4 w-full shrink-0 overflow-visible",
        positive ? "text-emerald-600" : "text-rose-600",
        className,
      )}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={lastPoint.x}
        cy={lastPoint.y}
        r="2"
        fill="currentColor"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
