import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/api-auth";
import { handleRouteError, requireOrgId } from "@/lib/api-route";
import { listResidentRegister } from "@/lib/register/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requirePermission(
      "house_queue:view",
      "house_queue:allocate",
      "house_queue:manage",
    );
    const organizationId = await requireOrgId();
    const data = await listResidentRegister(organizationId);
    return NextResponse.json(data);
  } catch (e) {
    return handleRouteError(e, {
      label: "GET /api/register",
      message: "Failed to load resident register",
    });
  }
}
