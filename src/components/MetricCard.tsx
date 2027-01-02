"use client";

import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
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

const VARIANT_STYLES: Record<
  MetricCardVariant,
  { dot: string | null; icon: string }
> = {
  default: {
    dot: null,
    icon: "text-muted-foreground/75",
  },
  navy: {
    dot: "bg-primary",
    icon: "text-primary/80",
  },
  brass: {
    dot: "bg-brass-500",
    icon: "text-brass-600 dark:text-brass-300",
  },
  info: {
    dot: "bg-sky-500",
    icon: "text-sky-600/85 dark:text-sky-400/85",
  },
  purple: {
    dot: "bg-violet-500",
    icon: "text-violet-600/85 dark:text-violet-400/85",
  },
  success: {
    dot: "bg-emerald-500",
    icon: "text-emerald-600/85 dark:text-emerald-400/85",
  },
  warning: {
    dot: "bg-amber-500",
    icon: "text-amber-600/90 dark:text-amber-400/90",
  },
  destructive: {
    dot: "bg-rose-500",
    icon: "text-rose-600/90 dark:text-rose-400/90",
  },
};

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
  onClick?: () => void;
  disabled?: boolean;
  titleAttr?: string;
  ariaLabel?: string;
  featured?: boolean;
  onPointerEnter?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  className?: string;
}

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
  onClick,
  disabled = false,
  titleAttr,
  ariaLabel,
  featured = false,
  onPointerEnter,
  onFocus,
  onBlur,
  className,
}: MetricCardProps) {
  const styles = VARIANT_STYLES[variant] ?? VARIANT_STYLES.default;
  const isInteractive = Boolean(href || (onClick && !disabled));

  const TrendIcon =
    !trend || trend.value === 0
      ? Minus
      : trend.value > 0
        ? ArrowUpRight
        : ArrowDownRight;

  const trendTone = (() => {
    if (!trend || trend.value === 0) {
      return "bg-muted text-muted-foreground";
    }
    const positiveIsGood = trend.positiveIsGood ?? true;
    const isGood = trend.value > 0 ? positiveIsGood : !positiveIsGood;
    return isGood
      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      : "bg-rose-500/10 text-rose-700 dark:text-rose-400";
  })();

  const surfaceClasses = cn(
    "metric-card group flex h-full w-full min-w-0 flex-col justify-between rounded-lg border border-border bg-card px-3.5 py-2.5 text-left transition-colors duration-150",
    isInteractive &&
      "cursor-pointer hover:border-foreground/20 hover:bg-muted/35 active:bg-muted/50 focus-visible:ring-ring focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none",
    disabled && "cursor-default opacity-80",
    featured && "border-primary/35 ring-1 ring-primary/10",
    className,
  );

  const inner = (
    <>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[11px] leading-4 font-medium tracking-[0.01em]">
            {styles.dot && (
              <span
                aria-hidden
                className={cn("h-1.5 w-1.5 shrink-0 rounded-full", styles.dot)}
              />
            )}
            <span className="truncate">{title}</span>
          </span>
          {Icon && (
            <Icon
              aria-hidden
              className={cn("h-3.5 w-3.5 shrink-0", styles.icon)}
              strokeWidth={1.75}
            />
          )}
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <div className="text-foreground flex min-w-0 items-center truncate text-[18px] leading-6 font-semibold tracking-[-0.02em] tabular-nums">
            {value}
          </div>

          {trend ? (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] leading-none font-medium tabular-nums",
                trendTone,
              )}
              title={trend.label}
            >
              <TrendIcon className="h-3 w-3 shrink-0" strokeWidth={2} />
              {trend.value > 0 ? `+${trend.value}` : trend.value}
              {trend.suffix ?? ""}
            </span>
          ) : badge ? (
            <span className="bg-muted text-muted-foreground shrink-0 truncate rounded px-1.5 py-0.5 text-[10px] leading-none font-medium">
              {badge}
            </span>
          ) : null}
        </div>

        {subtitle ? (
          <div className="text-muted-foreground/90 mt-1 truncate text-[11px] leading-4">
            {subtitle}
          </div>
        ) : null}
      </div>

      {breakdown && breakdown.length > 0 ? (
        <div className="border-border/60 text-muted-foreground mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t pt-1.5 text-[10.5px] leading-4 tabular-nums">
          {breakdown.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1">
              <span>{item.label}</span>
              <span className="text-foreground font-medium">{item.value}</span>
            </span>
          ))}
        </div>
      ) : null}

      {footer ? <div className="mt-2">{footer}</div> : null}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        title={titleAttr}
        aria-label={ariaLabel}
        data-featured={featured ? "true" : undefined}
        data-interactive="true"
        onPointerEnter={onPointerEnter}
        onFocus={onFocus}
        onBlur={onBlur}
        className={surfaceClasses}
      >
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={titleAttr}
        aria-label={ariaLabel}
        data-featured={featured ? "true" : undefined}
        data-interactive={isInteractive ? "true" : undefined}
        onPointerEnter={onPointerEnter}
        onFocus={onFocus}
        onBlur={onBlur}
        className={surfaceClasses}
      >
        {inner}
      </button>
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

export function MetricCardSkeleton({
  withSubtitle = true,
  className,
}: {
  withSubtitle?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "border-border bg-card flex h-full w-full min-w-0 flex-col rounded-lg border px-3.5 py-2.5",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="bg-muted h-3 w-20 animate-pulse rounded" />
        <div className="bg-muted h-3.5 w-3.5 shrink-0 animate-pulse rounded" />
      </div>
      <div className="bg-muted mt-2 h-5 w-14 animate-pulse rounded" />
      {withSubtitle && (
        <div className="bg-muted/70 mt-1.5 h-3 w-28 animate-pulse rounded" />
      )}
    </div>
  );
}
