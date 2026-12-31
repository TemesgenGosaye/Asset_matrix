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

const ICON_TONE: Record<MetricCardVariant, string> = {
  brass: "text-muted-foreground/70",
  navy: "text-muted-foreground/70",
  info: "text-muted-foreground/70",
  purple: "text-muted-foreground/70",
  warning: "text-amber-700/80",
  destructive: "text-rose-700/80",
  success: "text-muted-foreground/70",
  default: "text-muted-foreground/70",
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
  const TrendIcon =
    !trend || trend.value === 0
      ? Minus
      : trend.value > 0
        ? ArrowUpRight
        : ArrowDownRight;

  const surfaceClasses = cn(
    "metric-card group flex h-full w-full min-w-0 flex-col rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors duration-150",
    href && "hover:border-foreground/20 hover:bg-muted/25",
    featured && "border-foreground/20",
    className,
  );

  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground min-w-0 truncate text-[11px] leading-tight font-medium">
          {title}
        </span>
        {Icon && (
          <Icon
            aria-hidden
            className={cn("h-3.5 w-3.5 shrink-0", ICON_TONE[variant])}
            strokeWidth={1.75}
          />
        )}
      </div>

      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <div
          className={cn(
            "text-foreground min-w-0 truncate text-lg leading-tight font-semibold tracking-tight tabular-nums",
            valueClassName,
          )}
        >
          {value}
        </div>

        {trend ? (
          <span
            className="text-muted-foreground inline-flex shrink-0 items-center gap-0.5 text-[11px] leading-none font-medium tabular-nums"
            title={trend.label}
          >
            <TrendIcon className="h-3 w-3" strokeWidth={1.75} />
            {trend.value > 0 ? `+${trend.value}` : trend.value}
            {trend.suffix ?? ""}
          </span>
        ) : badge ? (
          <span className="text-muted-foreground shrink-0 truncate text-[10px] leading-none font-medium">
            {badge}
          </span>
        ) : null}
      </div>

      {subtitle ? (
        <div className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
          {subtitle}
        </div>
      ) : null}

      {breakdown && breakdown.length > 0 ? (
        <div className="border-border/70 text-muted-foreground mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t pt-1.5 text-[10.5px] leading-tight tabular-nums">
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
