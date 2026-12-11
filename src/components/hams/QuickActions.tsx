"use client";

import React from "react";
import Link from "next/link";
import {
  ListOrdered,
  KeyRound,
  Archive,
  Home,
  ClipboardCheck,
  Zap,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/react";

interface QuickActionsProps {
  pendingInspectionsCount: number;
  activeQueueCount: number;
}

export default function QuickActions({
  pendingInspectionsCount,
  activeQueueCount,
}: QuickActionsProps) {
  const t = useT();
  return (
    <Card className="bg-card text-card-foreground flex h-full flex-col justify-between rounded-xl border shadow-sm">
      <div>
        <CardHeader className="border-border/60 border-b pb-3">
          <div className="flex items-center gap-2">
            <Zap className="text-primary h-5 w-5" />
            <CardTitle className="text-base font-bold tracking-tight sm:text-lg">
              {t("hams.quickActions.title")}
            </CardTitle>
          </div>
          <CardDescription className="text-muted-foreground mt-0.5 text-xs">
            {t("hams.quickActions.subtitle")}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3 pt-4">
          {/* Prominent Inspection Alert Action when wait-state list is non-empty */}
          {pendingInspectionsCount > 0 && (
            <Link href="/houses/inspections" className="group block">
              <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 p-3 transition-colors hover:bg-amber-100/60 dark:border-amber-800 dark:bg-amber-950/30 dark:hover:bg-amber-900/40">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-amber-500/30 bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                        {t("hams.quickActions.needsInspection")}
                      </span>
                      <span className="py-0.2 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-black">
                        {pendingInspectionsCount}
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-[11px]">
                      {t("hams.quickActions.needsInspectionDesc")}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  className="h-8 bg-amber-500 text-xs font-semibold text-white hover:bg-amber-600 dark:text-black"
                >
                  {t("hams.quickActions.inspectNow")}
                </Button>
              </div>
            </Link>
          )}

          {/* Primary CTA: Run/Review Queue */}
          <Link href="/house-queue" className="group block">
            <div className="border-primary/30 bg-primary/5 hover:bg-primary/10 flex items-center justify-between rounded-lg border p-3.5 transition-colors">
              <div className="flex items-center gap-3">
                <div className="bg-primary/10 text-primary border-primary/20 flex h-9 w-9 items-center justify-center rounded-lg border">
                  <ListOrdered className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-foreground group-hover:text-primary text-sm font-bold tracking-wide transition-colors">
                      {t("hams.quickActions.runQueue")}
                    </span>
                    {activeQueueCount > 0 && (
                      <span className="bg-primary/15 text-primary border-primary/25 py-0.2 rounded border px-1.5 text-[10px] font-semibold">
                        {t("hams.quickActions.ready", {
                          count: String(activeQueueCount),
                        })}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    {t("hams.quickActions.runQueueDesc")}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="text-muted-foreground group-hover:text-primary h-4 w-4 transition-colors" />
            </div>
          </Link>

          {/* Secondary Quick Links Grid */}
          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
            <Link
              href="/houses/allocated"
              className="border-border bg-card hover:bg-muted/50 group flex flex-col rounded-lg border p-3 transition-colors"
            >
              <div className="text-muted-foreground group-hover:text-primary flex items-center justify-between">
                <KeyRound className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <span className="text-foreground mt-2 text-xs font-semibold">
                Allocated
              </span>
              <span className="text-muted-foreground mt-0.5 text-[11px]">
                Active tenant ledger
              </span>
            </Link>

            <Link
              href="/houses/terminated"
              className="border-border bg-card hover:bg-muted/50 group flex flex-col rounded-lg border p-3 transition-colors"
            >
              <div className="text-muted-foreground group-hover:text-primary flex items-center justify-between">
                <Archive className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <span className="text-foreground mt-2 text-xs font-semibold">
                Terminated
              </span>
              <span className="text-muted-foreground mt-0.5 text-[11px]">
                Leave & return records
              </span>
            </Link>

            <Link
              href="/household/register"
              className="border-border bg-card hover:bg-muted/50 group flex flex-col rounded-lg border p-3 transition-colors"
            >
              <div className="text-muted-foreground group-hover:text-primary flex items-center justify-between">
                <Home className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <span className="text-foreground mt-2 text-xs font-semibold">
                Register
              </span>
              <span className="text-muted-foreground mt-0.5 text-[11px]">
                House inventory & state
              </span>
            </Link>
          </div>
        </CardContent>
      </div>

      <div className="bg-muted/40 border-border text-muted-foreground flex items-center justify-between border-t p-3 text-[11px]">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Asset Manager, HR & Admin access</span>
        </div>
        <Link
          href="/house-queue/config"
          className="text-primary font-medium hover:underline"
        >
          Engine Config →
        </Link>
      </div>
    </Card>
  );
}
