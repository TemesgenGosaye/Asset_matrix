import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requirePermission, requireNotDemoMode } from "@/lib/api-auth";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  buildFixedAssetWhere,
  buildFixedAssetOrderBy,
  normalizePropertyKey,
} from "@/lib/fixed-asset-register";
import {
  getFixedAssetContext,
  parseFixedAssetParams,
  serializeFixedAsset,
} from "@/lib/fixed-asset-api";
import { validateBody, insertFixedAssetSchema } from "@/lib/validation";
import { validateMasterReferences } from "@/lib/master-validation";
import { createAuditLog, AUDIT_ACTIONS, AUDIT_ENTITIES } from "@/lib/audit-log";
import { invalidateFixedAssetAnalytics } from "@/lib/fixed-asset-analytics/service";
import { invalidateCache } from "@/lib/cache";
import { computeRowOrderSequenceWithRebalance } from "@/lib/fixed-asset-write";
import {
  resolvePropertyCodes,
  PropertyCodeError,
} from "@/lib/fixed-asset-property";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const ASSET_INCLUDE = {
  department: true,
  statusType: true,
  condition1Status: true,
  location: true,
  location1Rel: true,
  assetCategoryType: true,
  manufacturer: true,
  model: true,
  supplier: true,
} as const;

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
    if (params.batch) {
      const batchRows = await prisma.importRowResult.findMany({
        where: {
          batchId: params.batch,
          organizationId: context.organizationId,
          assetId: { not: null },
        },
        select: { assetId: true },
      });
      where.assetid = {
        in: batchRows
          .map((row) => row.assetId)
          .filter((id): id is string => Boolean(id)),
      };
    }
    const orderBy = buildFixedAssetOrderBy(params);
    const skip = ((params.page ?? 1) - 1) * (params.pageSize ?? 25);

    const [items, total] = await Promise.all([
      prisma.asset.findMany({
        where,
        orderBy,
        skip,
        take: params.pageSize,
        include: {
          department: true,
          statusType: true,
          location: true,
          assetCategoryType: true,
          manufacturer: true,
          model: true,
          supplier: true,
        },
      }),
      prisma.asset.count({ where }),
    ]);

    let facets: { key: string; count: number }[] = [];
    if (params.groupBy && params.groupBy !== "none") {
      if (params.groupBy === "department") {
        const grouped = await prisma.asset.groupBy({
          by: ["sourceDepartment"],
          where,
          _count: { _all: true },
        });
        facets = grouped.map((row) => ({
          key: row.sourceDepartment || "(blank)",
          count: row._count._all,
        }));
      } else if (params.groupBy === "categoryCode") {
        const grouped = await prisma.asset.groupBy({
          by: ["categoryCode"],
          where,
          _count: { _all: true },
        });
        facets = grouped.map((row) => ({
          key: row.categoryCode || "(blank)",
          count: row._count._all,
        }));
      } else {
        const grouped = await prisma.asset.groupBy({
          by: ["condition1"],
          where,
          _count: { _all: true },
        });
        facets = grouped.map((row) => ({
          key: row.condition1 || "(blank)",
          count: row._count._all,
        }));
      }
    }

    return NextResponse.json({
      items: items.map(serializeFixedAsset),
      total,
      page: params.page,
      pageSize: params.pageSize,
      pageCount: Math.ceil(total / (params.pageSize ?? 25)),
      facets,
    });
  } catch (error) {
    logger.error("Failed to list fixed assets", { error });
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

function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Create one or more register rows, optionally positioned relative to an
 * existing row (`position` + `referenceId`). Position is persisted via
 * `rowOrder` so the sheet keeps its Excel-like order across reloads.
 *
 * Property Nos are either taken from `serialnumber` (`propertyMode: "manual"`)
 * or derived from the neighbouring row (`propertyMode: "auto"`); derivation is
 * authoritative and runs inside the transaction so a batch cannot race.
 */
export async function POST(request: NextRequest) {
  if (!isFeatureEnabled("fixedAssetRegister")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const demoBlock = requireNotDemoMode();
  if (demoBlock) return demoBlock;
  try {
    const user = await requirePermission("asset:create");
    const context = await getFixedAssetContext(user);
    const orgId = context.organizationId;

    const body = (await request.json()) as Record<string, unknown>;
    const d = validateBody(insertFixedAssetSchema, body);
    if (d instanceof NextResponse) return d;

    let department: {
      id: string;
      code: string | null;
      name: string;
      isActive: boolean;
    } | null = null;
    if (d.departmentId) {
      department = await prisma.department.findFirst({
        where: { id: d.departmentId, organizationId: orgId },
        select: { id: true, code: true, name: true, isActive: true },
      });
      if (!department) {
        return NextResponse.json(
          { error: "Department not found in this organization" },
          { status: 400 },
        );
      }
      if (!department.isActive) {
        return NextResponse.json(
          {
            error: "Department is inactive; please select an active department",
          },
          { status: 400 },
        );
      }
    }

    const masterError = await validateMasterReferences(d, orgId);
    if (masterError) return masterError;

    const count = d.count ?? 1;

    const created = await prisma.$transaction(
      async (tx) => {
        const rowOrders = await computeRowOrderSequenceWithRebalance(
          tx,
          orgId,
          d.position,
          d.referenceId,
          count,
        );

        const propertyCodes = await resolvePropertyCodes(tx, {
          orgId,
          position: d.position,
          referenceId: d.referenceId,
          count,
          mode: d.propertyMode ?? "manual",
          manualCode: d.serialnumber,
        });

        const departmentCode = department?.code ?? d.departmentCode ?? null;
        const sourceDepartment = d.sourceDepartment ?? department?.name ?? null;

        const rows = [];
        for (let index = 0; index < count; index += 1) {
          const serialNumber = propertyCodes[index];
          const assettag = d.assettag?.trim() || serialNumber;
          const row = await tx.asset.create({
            data: {
              assetname: d.assetname,
              assetnameRaw: d.assetname,
              assettag,
              serialnumber: serialNumber,
              propertyKey: normalizePropertyKey(serialNumber),
              modelid: d.modelid ?? null,
              specs: d.specs ?? null,
              notes: d.notes ?? null,
              purchaseprice: d.purchaseprice ?? null,
              purchasedate: toDate(d.purchasedate),
              mobile: d.mobile ?? null,
              requestable: d.requestable ?? null,
              assetcategorytypeid: d.assetcategorytypeid ?? null,
              statustypeid: d.statustypeid ?? null,
              condition1StatusId: d.condition1StatusId ?? null,
              supplierid: d.supplierid ?? null,
              locationid: d.locationid ?? null,
              location1Id: d.location1Id ?? null,
              manufacturerid: d.manufacturerid ?? null,
              departmentId: department?.id ?? null,
              departmentCode,
              warrantyMonths: d.warrantyMonths ?? null,
              warrantyExpires: toDate(d.warrantyExpires),
              reviewsDate: toDate(d.reviewsDate),
              remark: d.remark ?? null,
              organizationId: orgId || null,
              creation_date: new Date(),
              rowOrder: rowOrders[index],
              categoryCode: d.categoryCode ?? null,
              serialNo: d.serialNo ?? null,
              condition1: d.condition1 ?? null,
              condition1Raw: d.condition1Raw ?? null,
              location1: d.location1 ?? null,
              location2Raw: d.location2Raw ?? null,
              condition2Raw: d.condition2Raw ?? null,
              financeNo: d.financeNo ?? null,
              financeNo1: d.financeNo1 ?? null,
              financeNo2: d.financeNo2 ?? null,
              additionalData: d.additionalData ?? null,
              hiddenInSource: d.hiddenInSource ?? false,
              sourceDepartment,
              sourceRow: d.sourceRow ?? null,
              reviewDate1: toDate(d.reviewDate1),
              reviewDate2Raw: d.reviewDate2 ?? null,
            } as Prisma.assetUncheckedCreateInput,
            include: ASSET_INCLUDE,
          });
          rows.push(row);
        }
        return rows;
      },
      { timeout: 30_000 },
    );

    invalidateCache("assets_all").catch(() => {});
    invalidateCache("asset_count").catch(() => {});
    createAuditLog({
      userId: user.id ?? null,
      action: AUDIT_ACTIONS.CREATE,
      entity: AUDIT_ENTITIES.ASSET,
      entityId: created[0]?.assetid ?? "",
      details: {
        count: created.length,
        assetnames: created.map((row) => row.assetname),
        serialnumbers: created.map((row) => row.serialnumber),
      },
    }).catch(() => {});
    invalidateFixedAssetAnalytics().catch(() => {});

    return NextResponse.json(
      {
        item: serializeFixedAsset(created[0]),
        items: created.map(serializeFixedAsset),
        count: created.length,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof PropertyCodeError) {
      const status = error.reason === "conflict" ? 409 : 400;
      return NextResponse.json(
        {
          error: error.message,
          code:
            error.reason === "conflict"
              ? "PROPERTY_CONFLICT"
              : "PROPERTY_DERIVATION_FAILED",
          field: "serialnumber",
          reason: error.reason,
        },
        { status },
      );
    }
    logger.error("Failed to insert fixed asset", { error });
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (error instanceof Error && error.message.startsWith("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        const target = (error.meta?.target as string[] | undefined)?.join(", ");
        return NextResponse.json(
          {
            error: `An asset with this ${target || "unique value"} already exists`,
          },
          { status: 409 },
        );
      }
      if (error.code === "P2003") {
        return NextResponse.json(
          { error: "Referenced record does not exist" },
          { status: 400 },
        );
      }
    }
    const message =
      error instanceof Error ? error.message : "Failed to insert asset";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
