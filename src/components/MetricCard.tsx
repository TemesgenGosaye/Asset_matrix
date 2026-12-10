"use client";

import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { TrendingUp, TrendingDown, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type MetricCardVariant =
  "brass" | "navy" | "warning" | "destructive" | "success" | "default";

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
  };
  badge?: string;
  breakdown?: Array<{
    label: string;
    value: number | string;
  }>;
  href?: string;
  className?: string;
}

export default function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = "brass",
  trend,
  badge,
  breakdown,
  href,
  className,
}: MetricCardProps) {
  const variantStyles = {
    brass: {
      accentBar:
        "bg-gradient-to-r from-brass-400 via-brass-500 to-brass-600/50",
      cardGradient:
        "from-brass-50/40 via-background to-background dark:from-brass-950/20",
      iconBg:
        "bg-gradient-to-br from-brass-500/15 to-brass-600/10 text-brass-600 dark:text-brass-300 border-brass-400/30 shadow-brass-500/10",
      iconGlow: "group-hover:shadow-lg group-hover:shadow-brass-500/20",
      valueColor:
        "text-foreground group-hover:text-brass-600 dark:group-hover:text-brass-400",
      badgeStyle:
        "bg-brass-50 dark:bg-brass-950/40 text-brass-700 dark:text-brass-300 border-brass-200 dark:border-brass-800",
      hoverBorder: "group-hover:border-brass-400/50",
    },
    navy: {
      accentBar: "bg-gradient-to-r from-blue-500 via-sky-500 to-blue-600/50",
      cardGradient:
        "from-blue-50/40 via-background to-background dark:from-blue-950/20",
      iconBg:
        "bg-gradient-to-br from-blue-500/15 to-sky-600/10 text-blue-600 dark:text-blue-400 border-blue-400/30 shadow-blue-500/10",
      iconGlow: "group-hover:shadow-lg group-hover:shadow-blue-500/20",
      valueColor:
        "text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400",
      badgeStyle:
        "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
      hoverBorder: "group-hover:border-blue-400/50",
    },
    warning: {
      accentBar:
        "bg-gradient-to-r from-amber-500 via-amber-500 to-amber-600/50",
      cardGradient:
        "from-amber-50/40 via-background to-background dark:from-amber-950/20",
      iconBg:
        "bg-gradient-to-br from-amber-500/15 to-amber-600/10 text-amber-600 dark:text-amber-400 border-amber-400/30 shadow-amber-500/10",
      iconGlow: "group-hover:shadow-lg group-hover:shadow-amber-500/20",
      valueColor:
        "text-foreground group-hover:text-amber-600 dark:group-hover:text-amber-500",
      badgeStyle:
        "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
      hoverBorder: "group-hover:border-amber-400/50",
    },
    destructive: {
      accentBar: "bg-gradient-to-r from-rose-500 via-rose-500 to-rose-600/50",
      cardGradient:
        "from-rose-50/40 via-background to-background dark:from-rose-950/20",
      iconBg:
        "bg-gradient-to-br from-rose-500/15 to-rose-600/10 text-rose-600 dark:text-rose-400 border-rose-400/30 shadow-rose-500/10",
      iconGlow: "group-hover:shadow-lg group-hover:shadow-rose-500/20",
      valueColor:
        "text-foreground group-hover:text-rose-600 dark:group-hover:text-rose-400",
      badgeStyle:
        "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900",
      hoverBorder: "group-hover:border-rose-400/50",
    },
    success: {
      accentBar:
        "bg-gradient-to-r from-emerald-500 via-emerald-500 to-emerald-600/50",
      cardGradient:
        "from-emerald-50/40 via-background to-background dark:from-emerald-950/20",
      iconBg:
        "bg-gradient-to-br from-emerald-500/15 to-emerald-600/10 text-emerald-600 dark:text-emerald-400 border-emerald-400/30 shadow-emerald-500/10",
      iconGlow: "group-hover:shadow-lg group-hover:shadow-emerald-500/20",
      valueColor:
        "text-foreground group-hover:text-emerald-600 dark:group-hover:text-emerald-400",
      badgeStyle:
        "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      hoverBorder: "group-hover:border-emerald-400/50",
    },
    default: {
      accentBar:
        "bg-gradient-to-r from-muted-foreground/40 via-muted-foreground/30 to-transparent",
      cardGradient: "from-muted/20 via-background to-background",
      iconBg:
        "bg-gradient-to-br from-muted to-muted/70 text-muted-foreground border-border shadow-sm",
      iconGlow: "group-hover:shadow-md",
      valueColor: "text-foreground",
      badgeStyle: "bg-muted text-muted-foreground border-border",
      hoverBorder: "group-hover:border-border",
    },
  }[variant];

  const cardContent = (
    <Card
      className={cn(
        "group bg-card text-card-foreground relative flex flex-col justify-between overflow-hidden rounded-2xl border shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl",
        "backdrop-blur-sm",
        variantStyles.hoverBorder,
        className,
      )}
    >
      {/* Background gradient overlay */}
      <div
        className={cn(
          "absolute inset-0 bg-gradient-to-br opacity-50 transition-opacity duration-300 group-hover:opacity-70",
          variantStyles.cardGradient,
        )}
      />

      {/* Accent bar with enhanced gradient */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 h-0.5 transition-all duration-300 group-hover:h-1",
          variantStyles.accentBar,
        )}
      />

      {/* Decorative corner element - smaller */}
      <div className="absolute top-0 right-0 h-16 w-16 opacity-5 blur-2xl transition-opacity duration-300 group-hover:opacity-10">
        <div
          className={cn("h-full w-full rounded-full", variantStyles.accentBar)}
        />
      </div>

      <CardContent className="relative z-10 flex h-full min-h-[110px] flex-col justify-between p-4">
        <div>
          {/* Header: Icon & Badge */}
          <div className="mb-2 flex items-start justify-between gap-2">
            {Icon && (
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border shadow-sm backdrop-blur-sm transition-all duration-300 group-hover:scale-105 group-hover:rotate-2",
                  variantStyles.iconBg,
                  variantStyles.iconGlow,
                )}
              >
                <Icon className="h-4.5 w-4.5" strokeWidth={2} />
              </div>
            )}

            {badge && (
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-wide uppercase backdrop-blur-sm",
                  variantStyles.badgeStyle,
                )}
              >
                {badge}
              </span>
            )}
          </div>

          {/* Title */}
          <div className="mb-2">
            <h3 className="text-muted-foreground/90 text-[11px] leading-tight font-semibold tracking-tight uppercase">
              {title}
            </h3>
          </div>

          {/* Main Value Display - Compact but prominent */}
          <div className="mb-1">
            <div
              className={cn(
                "text-2xl leading-none font-bold tracking-tight transition-all duration-300 sm:text-2xl",
                variantStyles.valueColor,
              )}
            >
              {value}
            </div>
          </div>

          {/* Subtitle - Compact */}
          {subtitle && (
            <div className="text-muted-foreground/80 text-[11px] leading-snug font-medium">
              {subtitle}
            </div>
          )}

          {/* Compact Breakdown Strip */}
          {breakdown && breakdown.length > 0 && (
            <div className="border-border/50 mt-2 flex flex-wrap items-center gap-1 border-t pt-2">
              {breakdown.map((item) => (
                <div
                  key={item.label}
                  className="bg-muted/70 border-border/50 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium shadow-sm backdrop-blur-sm"
                >
                  <span className="text-muted-foreground">{item.label}:</span>
                  <span className="text-foreground font-bold">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer: Trend or View Action */}
        {(trend || href) && (
          <div className="border-border/40 mt-2 flex items-center justify-between border-t pt-2">
            {trend ? (
              <div
                className={cn(
                  "flex items-center gap-1 text-xs font-semibold",
                  (trend.positiveIsGood ?? true)
                    ? trend.value >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                    : trend.value <= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400",
                )}
              >
                {trend.value >= 0 ? (
                  <TrendingUp className="h-3 w-3" strokeWidth={2.5} />
                ) : (
                  <TrendingDown className="h-3 w-3" strokeWidth={2.5} />
                )}
                <span>
                  {trend.value >= 0 ? `+${trend.value}` : trend.value}
                </span>
                {trend.label && (
                  <span className="text-muted-foreground text-[10px] font-medium">
                    {trend.label}
                  </span>
                )}
              </div>
            ) : (
              <div />
            )}

            {href && (
              <div className="text-muted-foreground group-hover:text-primary inline-flex items-center gap-1 text-[10px] font-semibold transition-all duration-300 group-hover:gap-1.5">
                <span>View</span>
                <ArrowRight className="h-3 w-3" strokeWidth={2.5} />
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="focus-visible:ring-ring block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      >
        {cardContent}
      </Link>
    );
  }

  return cardContent;
}
