import { type NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/api-auth";
import {
  BadRequestError,
  handleRouteError,
  requireOrgId,
} from "@/lib/api-route";
import {
  fetchAllAllocatedEntries,
  filterAndSortEntries,
} from "@/lib/occupied-houses/occupied-houses-query";
import { parseAllocatedSearchParams } from "@/lib/occupied-houses/occupied-houses-schemas";
import { buildOccupiedHousesWorkbookBuffer } from "@/lib/occupied-houses/occupied-houses-export";
import { ZodError } from "zod";

export async function GET(req: NextRequest) {
  try {
    await requirePermission("house_queue:view");
    const organizationId = await requireOrgId();
    const exportAll = req.nextUrl.searchParams.get("all") === "true";

    const allRows = await fetchAllAllocatedEntries(organizationId);
    const rows = exportAll
      ? allRows
      : filterAndSortEntries(
          allRows,
          parseAllocatedSearchParams(req.nextUrl.searchParams),
        );

    const buffer = await buildOccupiedHousesWorkbookBuffer(rows);
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="MSF_Occupied_Houses_${dateStamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof ZodError) {
      return handleRouteError(
        new BadRequestError(
          e.issues[0]?.message ?? "Invalid export parameters",
        ),
        {
          label: "GET /api/houses/allocated/export",
          message: "Invalid export parameters",
        },
      );
    }
    return handleRouteError(e, {
      label: "GET /api/houses/allocated/export",
      message: "Failed to export allocated houses",
    });
  }
}
