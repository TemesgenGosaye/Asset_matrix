"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  ALLOCATION_STATUSES,
  type AllocationStatus,
} from "@/lib/house-queue/state";

// ---------------------------------------------------------------------------
// House category colors (category → pill styling)
// ---------------------------------------------------------------------------

export const CATEGORY_COLORS: Record<string, string> = {
  Staff:
    "bg-sky-500/10 text-sky-700  border-sky-200 ",
  A: "bg-indigo-500/10 text-indigo-700  border-indigo-200 ",
  B: "bg-cyan-500/10 text-cyan-700  border-cyan-200 ",
  C: "bg-emerald-500/10 text-emerald-700  border-emerald-200 ",
  D: "bg-amber-500/10 text-amber-700  border-amber-200 ",
  E: "bg-slate-500/10 text-slate-700  border-slate-200 ",
};

const CATEGORY_ORDER = ["Staff", "A", "B", "C", "D", "E"] as const;

export function HouseCategoryBadge({
  category,
}: {
  category: string | null | undefined;
}) {
  if (!category) return <Badge variant="outline">—</Badge>;
  return (
    <Badge
      variant="outline"
      className={CATEGORY_COLORS[category] ?? "font-semibold whitespace-nowrap"}
    >
      {category}
    </Badge>
  );
}

export function sortCategories(a: string, b: string): number {
  const ia = CATEGORY_ORDER.indexOf(a as (typeof CATEGORY_ORDER)[number]);
  const ib = CATEGORY_ORDER.indexOf(b as (typeof CATEGORY_ORDER)[number]);
  return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
}

// ---------------------------------------------------------------------------
// Queue eligibility status badges
// ---------------------------------------------------------------------------

export const QUEUE_STATUS_META: Record<
  string,
  { variant: NonNullable<BadgeProps["variant"]>; className?: string }
> = {
  not_eligible: { variant: "outline" },
  waiting: {
    variant: "warning",
    className: "bg-amber-50 ",
  },
  no_house_available: {
    variant: "secondary",
    className: "bg-amber-50 ",
  },
  ready_for_allocation: {
    variant: "success",
    className: "bg-emerald-50 ",
  },
  allocated: {
    variant: "default",
    className: "bg-blue-500/10 text-blue-700 ",
  },
  release_pending: {
    variant: "warning",
    className:
      "bg-amber-500/10 text-amber-700  border-amber-200 ",
  },
  RELEASE_PENDING: {
    variant: "warning",
    className:
      "bg-amber-500/10 text-amber-700  border-amber-200 ",
  },
  skipped: {
    variant: "destructive",
    className: "bg-rose-500/10 text-rose-700 ",
  },
  deferred: {
    variant: "warning",
    className: "bg-amber-500/10 text-amber-700 ",
  },
  released: {
    variant: "secondary",
    className: "bg-slate-500/10 text-slate-700 ",
  },
  terminated: {
    variant: "secondary",
    className: "bg-zinc-500/10 text-zinc-700 ",
  },
};

export const QUEUE_STATUS_LABELS: Record<string, string> = {
  not_eligible: "Not Eligible",
  waiting: "Waiting",
  no_house_available: "No House Available",
  ready_for_allocation: "Ready for Allocation",
  allocated: "Allocated",
  release_pending: "Release Pending",
  RELEASE_PENDING: "Release Pending",
  skipped: "Skipped",
  deferred: "Deferred",
  released: "Released",
  terminated: "Terminated",
};

/** All statuses the queue can display, in display order. */
export const QUEUE_STATUS_ORDER: AllocationStatus[] = [...ALLOCATION_STATUSES];

export function QueueStatusBadge({ status }: { status: string }) {
  const meta = QUEUE_STATUS_META[status] ?? { variant: "outline" as const };
  return (
    <Badge variant={meta.variant} className={meta.className ?? ""}>
      {QUEUE_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Household (register) status badges
// ---------------------------------------------------------------------------

export const HOUSEHOLD_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  Active: {
    label: "Active",
    className:
      "bg-emerald-500/10 text-emerald-700  border-emerald-200 ",
  },
  Inactive: {
    label: "Inactive",
    className:
      "bg-rose-500/10 text-rose-700  border-rose-200 ",
  },
  PendingInspection: {
    label: "Pending Inspection",
    className:
      "bg-amber-500/10 text-amber-700  border-amber-200 ",
  },
  UnderMaintenance: {
    label: "Under Maintenance",
    className:
      "bg-violet-500/10 text-violet-700  border-violet-200 ",
  },
};

export function HouseholdStatusBadge({ status }: { status: string | null }) {
  const meta = HOUSEHOLD_STATUS_META[status ?? ""] ?? {
    label: status ?? "—",
    className: "text-muted-foreground",
  };
  return (
    <Badge variant="outline" className={meta.className}>
      {meta.label}
    </Badge>
  );
}
