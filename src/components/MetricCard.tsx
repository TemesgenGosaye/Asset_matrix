"use client";

import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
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

/**
 * Quiet monochrome chrome inspired by Stripe, Linear & Vercel:
 * neutral card surfaces, hairline borders, and color reserved strictly
 * for semantic status dots, icons, and trend deltas.
 */
const VARIANT_ACCENT: Record<
  MetricCardVariant,
  {
    dot: string;
    icon: string;
    badge: string;
  }
> = {
  brass: {
    dot: "bg-brass-500",
    icon: "text-brass-600",
    badge: "border-border bg-muted/45 text-muted-foreground",
  },
  navy: {
    dot: "bg-primary",
    icon: "text-primary",
    badge: "border-border bg-muted/45 text-muted-foreground",
  },
  info: {
    dot: "bg-sky-500",
    icon: "text-sky-600",
    badge: "border-sky-500/20 bg-sky-500/5 text-sky-700",
  },
  purple: {
    dot: "bg-purple-500",
    icon: "text-purple-600",
    badge: "border-purple-500/20 bg-purple-500/5 text-purple-700",
  },
  warning: {
    dot: "bg-amber-500",
    icon: "text-amber-600",
    badge: "border-amber-500/25 bg-amber-500/8 text-amber-700",
  },
  destructive: {
    dot: "bg-rose-500",
    icon: "text-rose-600",
    badge: "border-rose-500/25 bg-rose-500/8 text-rose-700",
  },
  success: {
    dot: "bg-emerald-500",
    icon: "text-emerald-600",
    badge: "border-emerald-500/25 bg-emerald-500/8 text-emerald-700",
  },
  default: {
    dot: "bg-muted-foreground/40",
    icon: "text-muted-foreground",
    badge: "border-border bg-muted/45 text-muted-foreground",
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
  const accent = VARIANT_ACCENT[variant];
  const isPositive = trend
    ? (trend.positiveIsGood ?? true)
      ? trend.value >= 0
      : trend.value <= 0
    : true;
  const TrendIcon =
    !trend || trend.value === 0
      ? Minus
      : trend.value > 0
        ? ArrowUpRight
        : ArrowDownRight;

  const isInteractive = Boolean(href);

  const surfaceClasses = cn(
    "metric-card group relative flex h-full w-full min-w-0 flex-col justify-between rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors duration-150",
    isInteractive
      ? "hover:border-foreground/20 hover:bg-muted/30"
      : "hover:border-foreground/15",
    featured && "border-foreground/25 bg-muted/20",
    className,
  );

  const inner = (
    <>
      {/* Header Zone: Calm label + subtle semantic indicator / icon */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[11px] leading-tight font-medium">
          <span
            aria-hidden
            className={cn("h-1.5 w-1.5 shrink-0 rounded-full", accent.dot)}
          />
          <span className="truncate">{title}</span>
          {isInteractive && (
            <ArrowUpRight
              aria-hidden
              className="text-muted-foreground/60 h-3 w-3 shrink-0 -translate-x-0.5 opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
              strokeWidth={2}
            />
          )}
        </span>
        {Icon && (
          <Icon
            aria-hidden
            className={cn("h-3.5 w-3.5 shrink-0 opacity-80", accent.icon)}
            strokeWidth={1.75}
          />
        )}
      </div>

      {/* Hero Data Zone: Tabular semi-bold value + inline delta */}
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <div
          className={cn(
            "text-foreground truncate text-xl leading-none font-semibold tracking-[-0.025em] tabular-nums sm:text-[1.35rem]",
            valueClassName,
          )}
        >
          {value}
        </div>

        {trend ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-0.5 text-[11px] leading-none font-medium tabular-nums",
              trend.value === 0
                ? "text-muted-foreground"
                : isPositive
                  ? "text-emerald-600"
                  : "text-rose-600",
            )}
            title={trend.label}
          >
            <TrendIcon className="h-3 w-3" strokeWidth={2.2} />
            {trend.value > 0 ? `+${trend.value}` : trend.value}
            {trend.suffix ?? ""}
          </span>
        ) : badge ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded border px-1.5 py-[1px] text-[10px] leading-tight font-medium",
              accent.badge,
            )}
          >
            {badge}
          </span>
        ) : null}
      </div>

      {/* Context Zone: Optional comparison / baseline subtext */}
      {subtitle && (
        <div className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
          {subtitle}
        </div>
      )}

      {/* Optional compact breakdown strip */}
      {breakdown && breakdown.length > 0 && (
        <div className="border-border/70 mt-2 flex flex-wrap items-center gap-1 border-t pt-1.5">
          {breakdown.map((item) => (
            <span
              key={item.label}
              className="bg-muted/45 text-muted-foreground inline-flex items-center gap-1 rounded px-1.5 py-[1px] text-[10px] leading-tight tabular-nums"
            >
              <span>{item.label}</span>
              <span className="text-foreground font-semibold">
                {item.value}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Trend / Sparkline Zone */}
      {footer && <div className="mt-2">{footer}</div>}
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
