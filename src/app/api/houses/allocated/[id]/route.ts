import { type NextRequest, NextResponse } from "next/server";
import { requireNotDemoMode, requirePermission } from "@/lib/api-auth";
import {
  BadRequestError,
  handleRouteError,
  requireOrgId,
} from "@/lib/api-route";
import {
  getEntryAuditHistory,
  updateAllocatedEntry,
} from "@/lib/occupied-houses/occupied-houses-query";
import { patchAllocatedEntrySchema } from "@/lib/occupied-houses/occupied-houses-schemas";
import { ZodError } from "zod";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    await requirePermission("house_queue:view");
    const organizationId = await requireOrgId();
    const { id } = await params;
    const history = await getEntryAuditHistory(organizationId, id);
    return NextResponse.json(history);
  } catch (e) {
    return handleRouteError(e, {
      label: "GET /api/houses/allocated/[id]",
      message: "Failed to load audit history",
    });
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const demoBlock = requireNotDemoMode();
    if (demoBlock) return demoBlock;

    const requester = await requirePermission(
      "house_queue:allocate",
      "house_queue:manage",
    );
    const organizationId = await requireOrgId();
    if (!requester.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body: unknown = await req.json();
    const parsed = patchAllocatedEntrySchema.parse(body);

    const updated = await updateAllocatedEntry({
      organizationId,
      id,
      userId: requester.id,
      data: parsed,
    });

    return NextResponse.json({ updated });
  } catch (e) {
    if (e instanceof ZodError) {
      return handleRouteError(
        new BadRequestError(e.issues[0]?.message ?? "Invalid update payload"),
        {
          label: "PATCH /api/houses/allocated/[id]",
          message: "Invalid update payload",
        },
      );
    }
    return handleRouteError(e, {
      label: "PATCH /api/houses/allocated/[id]",
      message: "Failed to update allocated house record",
    });
  }
}
