import "server-only";
import prisma from "@/lib/prisma";
import type { FixedAssetContext } from "@/lib/fixed-asset-api";

export type OperationalMetrics = {
  total: number;
  assigned: number;
  unassigned: number;
  byStatus: { name: string; count: number; color: string | null }[];
  byCategory: { name: string; count: number }[];
  byLocation: { name: string; count: number }[];
  totalAcquisitionCost: number | null;
  warrantyExpiring30: number;
  warrantyExpiring60: number;
  warrantyExpiring90: number;
  maintenanceDue: number;
  maintenanceOverdue: number;
  checkoutActive: number;
  checkoutReturned30d: number;
  ageBuckets: { label: string; count: number }[];
  missingLocation: number;
  missingOwner: number;
  recentChanges: {
    id: string;
    action: string;
    entity: string;
    entityId: string | null;
    createdAt: string;
    userName: string | null;
  }[];
};

function whereFor(ctx: FixedAssetContext) {
  const base: any = { organizationId: ctx.organizationId };
  if (!ctx.isAdmin) {
    base.OR = [
      { assetid: { in: ctx.assignedAssetIds } },
      { statustypeid: { in: ctx.availableStatusIds } },
    ];
  }
  return base;
}

export async function getOperationalAssetMetrics(
  ctx: FixedAssetContext,
): Promise<OperationalMetrics> {
  const where = whereFor(ctx);
  const now = new Date();
  const d30 = new Date(now);
  d30.setDate(d30.getDate() + 30);
  const d60 = new Date(now);
  d60.setDate(d60.getDate() + 60);
  const d90 = new Date(now);
  d90.setDate(d90.getDate() + 90);
  const d30Ago = new Date(now);
  d30Ago.setDate(d30Ago.getDate() - 30);

  const [
    total,
    assignedRows,
    byStatusRaw,
    byCategoryRaw,
    byLocationRaw,
    costAgg,
    w30,
    w60,
    w90,
    maintDue,
    maintOverdue,
    checkoutActive,
    checkoutReturned30d,
    missingLocation,
    recent,
    ageRows,
  ] = await Promise.all([
    prisma.asset.count({ where }),
    prisma.userAssets.findMany({
      where: { asset: where as any },
      select: { assetid: true },
      distinct: ["assetid"],
    }),
    prisma.asset.groupBy({
      by: ["statustypeid"],
      where,
      _count: { _all: true },
    }),
    prisma.asset.groupBy({
      by: ["categoryCode"],
      where,
      _count: { _all: true },
      orderBy: { _count: { categoryCode: "desc" } },
      take: 10,
    }),
    prisma.asset.groupBy({
      by: ["location1"],
      where,
      _count: { _all: true },
      orderBy: { _count: { location1: "desc" } },
      take: 10,
    }),
    prisma.asset.aggregate({
      where: { ...where, purchaseprice: { not: null } },
      _sum: { purchaseprice: true },
    }),
    prisma.asset.count({
      where: { ...where, warrantyExpires: { gte: now, lte: d30 } },
    }),
    prisma.asset.count({
      where: { ...where, warrantyExpires: { gte: now, lte: d60 } },
    }),
    prisma.asset.count({
      where: { ...where, warrantyExpires: { gte: now, lte: d90 } },
    }),
    prisma.maintenance_schedules
      .count({
        where: {
          isActive: true,
          nextDueDate: { gte: now, lte: d30 },
          asset: where as any,
        },
      })
      .catch(() => 0),
    prisma.maintenance_schedules
      .count({
        where: {
          isActive: true,
          nextDueDate: { lt: now },
          asset: where as any,
        },
      })
      .catch(() => 0),
    prisma.assetCheckout
      .count({ where: { status: "checked_out", asset: where as any } })
      .catch(() => 0),
    prisma.assetCheckout
      .count({
        where: {
          status: "returned",
          returnDate: { gte: d30Ago },
          asset: where as any,
        },
      })
      .catch(() => 0),
    prisma.asset.count({
      where: {
        ...where,
        AND: [
          { OR: [{ location1: null }, { location1: "" }] },
          { OR: [{ locationid: null }] },
        ],
      },
    }),
    prisma.$queryRaw<
      {
        id: string;
        action: string;
        entity: string;
        entityId: string | null;
        createdAt: Date;
        userName: string | null;
      }[]
    >`
      SELECT al.id, al.action, al.entity, al."entityId", al."createdAt", u.name as "userName"
      FROM "audit_logs" al
      LEFT JOIN "user" u ON u.id = al."userId"
      WHERE al.entity IN ('asset','Asset','fixed_asset_register')
        AND al."entityId" IN (SELECT "assetid"::text FROM "asset" WHERE "organizationId" = ${ctx.organizationId}::uuid)
      ORDER BY al."createdAt" DESC LIMIT 8
    `.catch(() => []),
    prisma.$queryRaw<{ label: string; count: bigint }[]>`
      SELECT CASE
        WHEN "purchasedate" IS NULL THEN 'Unknown'
        WHEN "purchasedate" >= NOW() - INTERVAL '1 year' THEN '< 1 year'
        WHEN "purchasedate" >= NOW() - INTERVAL '3 years' THEN '1-3 years'
        WHEN "purchasedate" >= NOW() - INTERVAL '5 years' THEN '3-5 years'
        ELSE '5+ years' END as label,
        COUNT(*)::bigint as count
      FROM "asset" WHERE "organizationId" = ${ctx.organizationId}::uuid
      GROUP BY 1 ORDER BY 1
    `.catch(() => []),
  ]);

  const statusIds = byStatusRaw
    .map((s) => s.statustypeid)
    .filter((x): x is string => Boolean(x));
  const statuses = statusIds.length
    ? await prisma.statusType.findMany({
        where: { statustypeid: { in: statusIds } },
        select: { statustypeid: true, statustypename: true, color: true },
      })
    : [];
  const statusMap = new Map(statuses.map((s) => [s.statustypeid, s]));
  const byStatus = byStatusRaw
    .map((r) => {
      const s = r.statustypeid ? statusMap.get(r.statustypeid) : null;
      return {
        name: s?.statustypename ?? "Unspecified",
        count: r._count._all,
        color: s?.color ?? null,
      };
    })
    .sort((a, b) => b.count - a.count);

  const assigned = assignedRows.length;
  return {
    total,
    assigned,
    unassigned: Math.max(total - assigned, 0),
    byStatus,
    byCategory: byCategoryRaw.map((r) => ({
      name: r.categoryCode || "Uncategorized",
      count: r._count._all,
    })),
    byLocation: byLocationRaw.map((r) => ({
      name: r.location1 || "Unknown",
      count: r._count._all,
    })),
    totalAcquisitionCost: costAgg._sum.purchaseprice
      ? Number(costAgg._sum.purchaseprice)
      : null,
    warrantyExpiring30: w30,
    warrantyExpiring60: w60,
    warrantyExpiring90: w90,
    maintenanceDue: maintDue,
    maintenanceOverdue: maintOverdue,
    checkoutActive,
    checkoutReturned30d,
    ageBuckets: ageRows.map((r) => ({
      label: r.label,
      count: Number(r.count),
    })),
    missingLocation,
    missingOwner: Math.max(total - assigned, 0),
    recentChanges: (recent as any[]).map((r) => ({
      id: String(r.id),
      action: String(r.action),
      entity: String(r.entity),
      entityId: r.entityId ?? null,
      createdAt:
        r.createdAt instanceof Date
          ? r.createdAt.toISOString()
          : String(r.createdAt),
      userName: r.userName ?? null,
    })),
  };
}
