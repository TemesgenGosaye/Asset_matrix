import { type NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/api-auth";
import {
  BadRequestError,
  handleRouteError,
  requireOrgId,
} from "@/lib/api-route";
import { queryAllocatedHouses } from "@/lib/occupied-houses/occupied-houses-query";
import { parseAllocatedSearchParams } from "@/lib/occupied-houses/occupied-houses-schemas";
import { ZodError } from "zod";

export async function GET(req: NextRequest) {
  try {
    await requirePermission("house_queue:view");
    const organizationId = await requireOrgId();
    const params = parseAllocatedSearchParams(req.nextUrl.searchParams);
    const result = await queryAllocatedHouses(organizationId, params);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof ZodError) {
      return handleRouteError(
        new BadRequestError(e.issues[0]?.message ?? "Invalid query parameters"),
        {
          label: "GET /api/houses/allocated",
          message: "Invalid query parameters",
        },
      );
    }
    return handleRouteError(e, {
      label: "GET /api/houses/allocated",
      message: "Failed to load allocated houses",
    });
  }
}
