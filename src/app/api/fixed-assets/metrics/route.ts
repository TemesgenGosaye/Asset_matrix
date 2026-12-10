import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requirePermission } from "@/lib/api-auth";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { buildFixedAssetWhere } from "@/lib/fixed-asset-register";
import {
  getFixedAssetContext,
  parseFixedAssetParams,
} from "@/lib/fixed-asset-api";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

function startOfMonth(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export async function GET(request: NextRequest) {
  if (!isFeatureEnabled("fixedAssetRegister")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    const user = await requirePermission("asset:view");
    const context = await getFixedAssetContext(user);
    const params = parseFixedAssetParams(request.nextUrl.searchParams);
    const where = buildFixedAssetWhere(
      params,
      context.organizationId,
      context.isAdmin,
      context.assignedAssetIds,
      context.availableStatusIds,
    );

    const now = new Date();
    const in30 = new Date(now);
    in30.setDate(in30.getDate() + 30);
    const in60 = new Date(now);
    in60.setDate(in60.getDate() + 60);
    const in90 = new Date(now);
    in90.setDate(in90.getDate() + 90);
    const monthStart = startOfMonth(now);
    const lastMonthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
    );

    const and = (extra: object) => ({ AND: [where, extra] });
    const [
      total,
      sumAgg,
      statusGroups,
      noLocation,
      missingData,
      warranty30,
      warranty60,
      warranty90,
      overdueReview,
      addedThisMonth,
      addedLastMonth,
      unassignedCount,
    ] = await Promise.all([
      prisma.asset.count({ where }),
      prisma.asset.aggregate({ where, _sum: { purchaseprice: true } }),
      prisma.asset.groupBy({
        by: ["statustypeid"],
        where,
        _count: { _all: true },
      }),
      prisma.asset.count({
        where: and({
          locationid: null,
          location1Id: null,
          OR: [{ location1: null }, { location1: "" }],
        }),
      }),
      prisma.asset.count({
        where: and({
          OR: [{ serialnumber: "" }, { assetname: "" }, { statustypeid: null }],
        }),
      }),
      prisma.asset.count({
        where: and({ warrantyExpires: { gte: now, lte: in30 } }),
      }),
      prisma.asset.count({
        where: and({ warrantyExpires: { gte: now, lte: in60 } }),
      }),
      prisma.asset.count({
        where: and({ warrantyExpires: { gte: now, lte: in90 } }),
      }),
      prisma.asset.count({ where: and({ reviewsDate: { lt: now } }) }),
      prisma.asset.count({
        where: and({ creation_date: { gte: monthStart } }),
      }),
      prisma.asset.count({
        where: and({ creation_date: { gte: lastMonthStart, lt: monthStart } }),
      }),
      prisma.asset.count({ where: and({ userAssets: { none: {} } }) }),
    ]);

    const statusIds = statusGroups
      .map((g) => g.statustypeid)
      .filter((id): id is string => Boolean(id));
    const statuses = statusIds.length
      ? await prisma.statusType.findMany({
          where: { statustypeid: { in: statusIds } },
          select: { statustypeid: true, statustypename: true },
        })
      : [];
    const nameById = new Map(
      statuses.map((s) => [s.statustypeid, s.statustypename]),
    );

    const byStatus: Record<string, number> = {};
    for (const g of statusGroups) {
      const name =
        (g.statustypeid ? nameById.get(g.statustypeid) : null) || "Unspecified";
      byStatus[name] = (byStatus[name] || 0) + g._count._all;
    }

    const unassigned = unassignedCount;
    const normalize = (s: string) => s.toLowerCase();
    const findCount = (pred: (n: string) => boolean) =>
      Object.entries(byStatus)
        .filter(([n]) => pred(normalize(n)))
        .reduce((a, [, v]) => a + v, 0);

    const deployed = findCount(
      (n) => n.includes("deploy") && !n.includes("deployable"),
    );
    const deployable = findCount(
      (n) =>
        n.includes("deployable") ||
        n === "available" ||
        n.includes("in stock") ||
        n.includes("ready"),
    );
    const inMaintenance = findCount(
      (n) => n.includes("maint") || n.includes("repair"),
    );
    const retired = findCount(
      (n) =>
        n.includes("retir") ||
        n.includes("disposed") ||
        n.includes("scrap") ||
        n.includes("demol"),
    );
    const lost = findCount(
      (n) =>
        n.includes("lost") || n.includes("stolen") || n.includes("missing"),
    );

    return NextResponse.json({
      total,
      totalAcquisitionValue: sumAgg._sum.purchaseprice
        ? Number(sumAgg._sum.purchaseprice)
        : 0,
      byStatus,
      deployed,
      deployable,
      inMaintenance,
      retired,
      lost,
      utilizationPct:
        deployable > 0 ? Math.round((deployed / deployable) * 1000) / 10 : null,
      unassigned,
      noLocation,
      missingData,
      warrantyExpiring30: warranty30,
      warrantyExpiring60: warranty60,
      warrantyExpiring90: warranty90,
      overdueReview,
      addedThisMonth,
      addedLastMonth,
      addedDelta: addedThisMonth - addedLastMonth,
    });
  } catch (error) {
    logger.error("Failed to load fixed asset metrics", { error });
    const message = error instanceof Error ? error.message : "Unknown error";
    const status =
      message === "Unauthorized"
        ? 401
        : message.startsWith("Forbidden")
          ? 403
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
