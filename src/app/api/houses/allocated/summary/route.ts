import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/api-auth";
import { handleRouteError, requireOrgId } from "@/lib/api-route";
import { getAllocatedHousesSummary } from "@/lib/occupied-houses/occupied-houses-query";

export async function GET() {
  try {
    await requirePermission("house_queue:view");
    const organizationId = await requireOrgId();
    const summary = await getAllocatedHousesSummary(organizationId);
    return NextResponse.json(summary);
  } catch (e) {
    return handleRouteError(e, {
      label: "GET /api/houses/allocated/summary",
      message: "Failed to load allocated houses summary",
    });
  }
}
