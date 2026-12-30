"use client";

import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export type MetricCardVariant =
  | "brass"
  | "navy"
  | "info"
  | "purple"
  | "warning"
  | "destructive"
  | "success"
  | "default";

export interface MetricCardProps {
  title: string;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  variant?: MetricCardVariant;
  trend?: {
    value: number;
    label?: string;
    positiveIsGood?: boolean;
    suffix?: string;
  };
  badge?: string;
  breakdown?: Array<{
    label: string;
    value: number | string;
  }>;
  footer?: React.ReactNode;
  href?: string;
  titleAttr?: string;
  ariaLabel?: string;
  featured?: boolean;
  onPointerEnter?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  valueClassName?: string;
  className?: string;
}

const VARIANT_STYLES: Record<
  MetricCardVariant,
  {
    icon: string;
    badge: string;
    hoverBorder: string;
    dot: string;
  }
> = {
  brass: {
    icon: "border-brass-500/25 bg-brass-500/10 text-brass-600",
    badge: "border-brass-500/25 bg-brass-500/10 text-brass-600",
    hoverBorder: "hover:border-brass-500/40",
    dot: "bg-brass-500",
  },
  navy: {
    icon: "border-primary/20 bg-primary/10 text-primary",
    badge: "border-primary/20 bg-primary/10 text-primary",
    hoverBorder: "hover:border-primary/40",
    dot: "bg-primary",
  },
  info: {
    icon: "border-sky-500/20 bg-sky-500/10 text-sky-600",
    badge: "border-sky-500/20 bg-sky-500/10 text-sky-700",
    hoverBorder: "hover:border-sky-500/40",
    dot: "bg-sky-500",
  },
  purple: {
    icon: "border-purple-500/20 bg-purple-500/10 text-purple-600",
    badge: "border-purple-500/20 bg-purple-500/10 text-purple-700",
    hoverBorder: "hover:border-purple-500/40",
    dot: "bg-purple-500",
  },
  warning: {
    icon: "border-amber-500/25 bg-amber-500/10 text-amber-600",
    badge: "border-amber-500/25 bg-amber-500/10 text-amber-700",
    hoverBorder: "hover:border-amber-500/45",
    dot: "bg-amber-500",
  },
  destructive: {
    icon: "border-rose-500/25 bg-rose-500/10 text-rose-600",
    badge: "border-rose-500/25 bg-rose-500/10 text-rose-700",
    hoverBorder: "hover:border-rose-500/45",
    dot: "bg-rose-500",
  },
  success: {
    icon: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600",
    badge: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700",
    hoverBorder: "hover:border-emerald-500/45",
    dot: "bg-emerald-500",
  },
  default: {
    icon: "border-border bg-muted/60 text-muted-foreground",
    badge: "border-border bg-muted/60 text-muted-foreground",
    hoverBorder: "hover:border-primary/35",
    dot: "bg-muted-foreground/50",
  },
};

export default function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = "default",
  trend,
  badge,
  breakdown,
  footer,
  href,
  titleAttr,
  ariaLabel,
  featured = false,
  onPointerEnter,
  onFocus,
  onBlur,
  valueClassName,
  className,
}: MetricCardProps) {
  const styles = VARIANT_STYLES[variant];
  const isPositive = trend
    ? (trend.positiveIsGood ?? true)
      ? trend.value >= 0
      : trend.value <= 0
    : true;
  const TrendIcon =
    !trend || trend.value === 0
      ? Minus
      : trend.value > 0
        ? TrendingUp
        : TrendingDown;

  const surfaceClasses = cn(
    "metric-card group relative flex h-full w-full min-w-0 flex-col justify-between overflow-hidden rounded-lg border border-border/85 bg-card px-3 py-2.5 text-left shadow-[var(--shadow-sm)] transition-colors duration-150",
    styles.hoverBorder,
    featured && "border-primary/45 ring-1 ring-primary/20",
    className,
  );

  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[11px] leading-tight font-medium tracking-[0.03em] uppercase">
          {!Icon && (
            <span
              className={cn("h-1.5 w-1.5 shrink-0 rounded-full", styles.dot)}
              aria-hidden
            />
          )}
          <span className="truncate">{title}</span>
        </span>
        {Icon && (
          <span
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border",
              styles.icon,
            )}
            aria-hidden
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
        )}
      </div>

      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <div
          className={cn(
            "text-foreground truncate text-xl leading-tight font-semibold tracking-tight tabular-nums",
            valueClassName,
          )}
        >
          {value}
        </div>

        {trend ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] leading-none font-medium tabular-nums",
              trend.value === 0
                ? "bg-muted text-muted-foreground"
                : isPositive
                  ? "bg-emerald-500/10 text-emerald-700"
                  : "bg-rose-500/10 text-rose-700",
            )}
            title={trend.label}
          >
            <TrendIcon className="h-2.5 w-2.5" strokeWidth={2.25} />
            {trend.value > 0 ? `+${trend.value}` : trend.value}
            {trend.suffix ?? ""}
          </span>
        ) : badge ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] leading-none font-medium",
              styles.badge,
            )}
          >
            {badge}
          </span>
        ) : null}
      </div>

      {subtitle && (
        <div className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
          {subtitle}
        </div>
      )}

      {breakdown && breakdown.length > 0 && (
        <div className="border-border/50 mt-1.5 flex flex-wrap items-center gap-1 border-t pt-1.5">
          {breakdown.map((item) => (
            <span
              key={item.label}
              className="bg-muted/60 text-muted-foreground inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] leading-none tabular-nums"
            >
              <span>{item.label}</span>
              <span className="text-foreground font-semibold">
                {item.value}
              </span>
            </span>
          ))}
        </div>
      )}

      {footer && <div className="mt-1.5">{footer}</div>}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        title={titleAttr}
        aria-label={ariaLabel}
        data-featured={featured ? "true" : undefined}
        onPointerEnter={onPointerEnter}
        onFocus={onFocus}
        onBlur={onBlur}
        className={cn(
          surfaceClasses,
          "focus-visible:ring-ring focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none",
        )}
      >
        {inner}
      </Link>
    );
  }

  return (
    <div
      title={titleAttr}
      aria-label={ariaLabel}
      data-featured={featured ? "true" : undefined}
      onPointerEnter={onPointerEnter}
      onFocus={onFocus}
      onBlur={onBlur}
      className={surfaceClasses}
    >
      {inner}
    </div>
  );
}
