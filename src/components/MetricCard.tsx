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

const VARIANT_STYLES: Record<
  MetricCardVariant,
  {
    rail: string;
    icon: string;
    badge: string;
    hoverBorder: string;
  }
> = {
  brass: {
    rail: "bg-brass-500",
    icon: "bg-brass-500/10 text-brass-600 ring-brass-500/25",
    badge: "bg-brass-500/10 text-brass-600 ring-brass-500/25",
    hoverBorder: "hover:border-brass-500/45",
  },
  navy: {
    rail: "bg-primary",
    icon: "bg-primary/10 text-primary ring-primary/20",
    badge: "bg-primary/10 text-primary ring-primary/20",
    hoverBorder: "hover:border-primary/45",
  },
  info: {
    rail: "bg-sky-500",
    icon: "bg-sky-500/10 text-sky-600 ring-sky-500/20",
    badge: "bg-sky-500/10 text-sky-700 ring-sky-500/20",
    hoverBorder: "hover:border-sky-500/45",
  },
  purple: {
    rail: "bg-purple-500",
    icon: "bg-purple-500/10 text-purple-600 ring-purple-500/20",
    badge: "bg-purple-500/10 text-purple-700 ring-purple-500/20",
    hoverBorder: "hover:border-purple-500/45",
  },
  warning: {
    rail: "bg-amber-500",
    icon: "bg-amber-500/10 text-amber-600 ring-amber-500/25",
    badge: "bg-amber-500/10 text-amber-700 ring-amber-500/25",
    hoverBorder: "hover:border-amber-500/50",
  },
  destructive: {
    rail: "bg-rose-500",
    icon: "bg-rose-500/10 text-rose-600 ring-rose-500/25",
    badge: "bg-rose-500/10 text-rose-700 ring-rose-500/25",
    hoverBorder: "hover:border-rose-500/50",
  },
  success: {
    rail: "bg-emerald-500",
    icon: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/25",
    badge: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25",
    hoverBorder: "hover:border-emerald-500/50",
  },
  default: {
    rail: "bg-muted-foreground/40",
    icon: "bg-muted/70 text-muted-foreground ring-border",
    badge: "bg-muted/70 text-muted-foreground ring-border",
    hoverBorder: "hover:border-primary/40",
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
        ? ArrowUpRight
        : ArrowDownRight;

  const isInteractive = Boolean(href);

  const surfaceClasses = cn(
    "metric-card group relative flex h-full w-full min-w-0 flex-col justify-between overflow-hidden rounded-lg border border-border/80 bg-gradient-to-b from-card to-muted/[0.18] py-2.5 pr-3 pl-3.5 text-left shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-all duration-150",
    styles.hoverBorder,
    isInteractive &&
      "hover:-translate-y-px hover:shadow-[0_6px_16px_-6px_rgb(15_23_42/0.12)] motion-reduce:hover:translate-y-0",
    featured &&
      "border-primary/45 ring-1 ring-primary/20 shadow-[0_4px_14px_-4px_rgb(15_23_42/0.10)]",
    className,
  );

  const inner = (
    <>
      {/* Precision semantic left accent rail */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-[3px] opacity-75 transition-opacity duration-150 group-hover:opacity-100",
          styles.rail,
          featured && "opacity-100",
        )}
      />

      {/* Row 1: Micro-label + affordance + tinted icon chip */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground flex min-w-0 items-center gap-1 text-[10.5px] leading-tight font-semibold tracking-[0.05em] uppercase">
          <span className="truncate">{title}</span>
          {isInteractive && (
            <ArrowUpRight
              aria-hidden
              className="text-muted-foreground/70 h-3 w-3 shrink-0 -translate-x-0.5 opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
              strokeWidth={2}
            />
          )}
        </span>
        {Icon && (
          <span
            aria-hidden
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset",
              styles.icon,
            )}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.85} />
          </span>
        )}
      </div>

      {/* Row 2: Executive tabular figure + trend / badge pill */}
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <div
          className={cn(
            "text-foreground truncate text-[1.35rem] leading-none font-bold tracking-[-0.025em] tabular-nums",
            valueClassName,
          )}
        >
          {value}
        </div>

        {trend ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums ring-1 ring-inset",
              trend.value === 0
                ? "bg-muted/80 text-muted-foreground ring-border"
                : isPositive
                  ? "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25"
                  : "bg-rose-500/10 text-rose-700 ring-rose-500/25",
            )}
            title={trend.label}
          >
            <TrendIcon className="h-2.5 w-2.5" strokeWidth={2.4} />
            {trend.value > 0 ? `+${trend.value}` : trend.value}
            {trend.suffix ?? ""}
          </span>
        ) : badge ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold ring-1 ring-inset",
              styles.badge,
            )}
          >
            {badge}
          </span>
        ) : null}
      </div>

      {/* Row 3: Optional contextual subtitle */}
      {subtitle && (
        <div className="text-muted-foreground mt-1.5 truncate text-[11px] leading-tight">
          {subtitle}
        </div>
      )}

      {/* Optional compact breakdown strip */}
      {breakdown && breakdown.length > 0 && (
        <div className="border-border/60 mt-2 flex flex-wrap items-center gap-1 border-t pt-1.5">
          {breakdown.map((item) => (
            <span
              key={item.label}
              className="bg-background/85 text-muted-foreground ring-border/60 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] leading-none tabular-nums ring-1 ring-inset"
            >
              <span>{item.label}</span>
              <span className="text-foreground font-semibold">
                {item.value}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Optional footer slot (e.g., sparklines) */}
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
