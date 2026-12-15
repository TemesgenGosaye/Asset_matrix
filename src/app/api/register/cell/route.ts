import { type NextRequest, NextResponse } from "next/server";
import { requireNotDemoMode, requirePermission } from "@/lib/api-auth";
import { handleRouteError, requireOrgId } from "@/lib/api-route";
import { updateRegisterCell } from "@/lib/register/service";
import { REGISTER_EDITABLE_FIELDS } from "@/lib/register/format";

export async function PATCH(req: NextRequest) {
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
    const body: unknown = await req.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }
    const { allocationId, field, value } = body as Record<string, unknown>;
    if (typeof allocationId !== "string" || !allocationId) {
      return NextResponse.json(
        { error: "allocationId is required" },
        { status: 400 },
      );
    }
    if (
      typeof field !== "string" ||
      !(REGISTER_EDITABLE_FIELDS as readonly string[]).includes(field)
    ) {
      return NextResponse.json(
        { error: "Field is not editable" },
        { status: 400 },
      );
    }
    const row = await updateRegisterCell({
      organizationId,
      allocationId,
      field: field as (typeof REGISTER_EDITABLE_FIELDS)[number],
      value,
      changedById: requester.id,
    });
    if (!row) {
      return NextResponse.json(
        { error: "Allocation not found" },
        { status: 404 },
      );
    }
    return NextResponse.json({ row });
  } catch (e) {
    return handleRouteError(e, {
      label: "PATCH /api/register/cell",
      message: "Failed to update register cell",
    });
  }
}
