import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requirePermission, requireNotDemoMode } from "@/lib/api-auth";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  getFixedAssetContext,
  serializeFixedAsset,
} from "@/lib/fixed-asset-api";
import { normalizePropertyKey } from "@/lib/fixed-asset-register";
import { createAuditLog } from "@/lib/audit-log";
import { conflictResponse } from "@/lib/concurrency";
import { computeRowOrderWithRebalance } from "@/lib/fixed-asset-write";
import { invalidateFixedAssetAnalytics } from "@/lib/fixed-asset-analytics/service";
import { validateMasterReferences } from "@/lib/master-validation";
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

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isFeatureEnabled("fixedAssetRegister")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    const user = await requirePermission("asset:view");
    const context = await getFixedAssetContext(user);
    const { id } = await params;
    const asset = await prisma.asset.findFirst({
      where: { assetid: id, organizationId: context.organizationId },
      include: ASSET_INCLUDE,
    });
    if (!asset)
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    return NextResponse.json({ item: serializeFixedAsset(asset) });
  } catch (error) {
    logger.error("Failed to load fixed asset", { error });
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

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isFeatureEnabled("fixedAssetRegister")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const demoBlock = requireNotDemoMode();
  if (demoBlock) return demoBlock;
  try {
    const user = await requirePermission("asset:edit");
    const context = await getFixedAssetContext(user);
    const { id } = await params;
    const existing = await prisma.asset.findFirst({
      where: { assetid: id, organizationId: context.organizationId },
    });
    if (!existing)
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });

    const body = (await request.json()) as Record<string, unknown>;
    const conflict = conflictResponse(
      body._expectedVersion as string | undefined,
      existing.change_date,
    );
    if (conflict) return conflict;

    const data: Record<string, unknown> = {};
    const textFields = [
      "assetname",
      "serialnumber",
      "assettag",
      "notes",
      "specs",
      "sourceDepartment",
      "categoryCode",
      "serialNo",
      "condition1",
      "condition1Raw",
      "location1",
      "location2Raw",
      "condition2Raw",
      "reviewDate2Raw",
      "financeNo",
      "additionalData",
    ] as const;
    for (const field of textFields) {
      if (typeof body[field] === "string") data[field] = body[field];
    }
    // Keep the searchable/normalized columns in step with the edited values.
    if (typeof body.serialnumber === "string") {
      data.propertyKey = normalizePropertyKey(body.serialnumber);
    }
    if (typeof body.assetname === "string") {
      data.assetnameRaw = body.assetname;
    }
    const fkFields = [
      "location1Id",
      "locationid",
      "condition1StatusId",
      "statustypeid",
      "assetcategorytypeid",
    ] as const;
    for (const field of fkFields) {
      if (body[field] === null || body[field] === "") {
        data[field] = null;
      } else if (typeof body[field] === "string") {
        data[field] = body[field];
      }
    }
    const masterError = await validateMasterReferences(
      {
        location1Id:
          typeof body.location1Id === "string" ? body.location1Id : undefined,
        locationid:
          typeof body.locationid === "string" ? body.locationid : undefined,
        condition1StatusId:
          typeof body.condition1StatusId === "string"
            ? body.condition1StatusId
            : undefined,
        statustypeid:
          typeof body.statustypeid === "string" ? body.statustypeid : undefined,
        assetcategorytypeid:
          typeof body.assetcategorytypeid === "string"
            ? body.assetcategorytypeid
            : undefined,
      },
      context.organizationId,
      existing,
    );
    if (masterError) return masterError;
    for (const field of ["reviewDate1", "reviewsDate"] as const) {
      if (typeof body[field] === "string" && body[field]) {
        const date = new Date(body[field]);
        if (!Number.isNaN(date.getTime())) data[field] = date;
      }
    }
    if (typeof body.hiddenInSource === "boolean")
      data.hiddenInSource = body.hiddenInSource;

    const position = body.position;
    if (position === "above" || position === "below" || position === "end") {
      const referenceId =
        typeof body.referenceId === "string" ? body.referenceId : null;
      data.rowOrder = await prisma.$transaction(
        (tx) =>
          computeRowOrderWithRebalance(
            tx,
            context.organizationId,
            position,
            referenceId,
          ),
        { timeout: 30_000 },
      );
    }

    if (!Object.keys(data).length) {
      return NextResponse.json(
        { error: "No editable fields provided" },
        { status: 400 },
      );
    }
    data.change_date = new Date();

    const updated = await prisma.asset.update({
      where: { assetid: id },
      data,
      include: ASSET_INCLUDE,
    });
    await createAuditLog({
      userId: user.id ?? null,
      action: "asset.register.update",
      entity: "asset",
      entityId: id,
      details: { before: existing, after: updated, fields: Object.keys(data) },
    });
    await invalidateFixedAssetAnalytics();
    return NextResponse.json({ item: serializeFixedAsset(updated) });
  } catch (error) {
    logger.error("Failed to update fixed asset", { error });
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
