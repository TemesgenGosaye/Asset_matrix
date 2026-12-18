import { type NextRequest, NextResponse } from "next/server";
import { requireNotDemoMode, requirePermission } from "@/lib/api-auth";
import { handleRouteError, requireOrgId } from "@/lib/api-route";
import { validateBody } from "@/lib/validation";
import { prepareReleaseOccupiedEntrySchema } from "@/lib/occupied-houses/occupied-houses-schemas";
import { prepareOccupiedEntryForRelease } from "@/lib/occupied-houses/occupied-houses-query";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const demoBlock = requireNotDemoMode();
    if (demoBlock) return demoBlock;

    const user = await requirePermission("house_queue:manage");
    const userId = user.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const organizationId = await requireOrgId();
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const data = validateBody(prepareReleaseOccupiedEntrySchema, body);
    if (data instanceof NextResponse) return data;

    const result = await prepareOccupiedEntryForRelease({
      organizationId,
      entryId: id,
      userId,
      note: data.note ?? null,
    });

    return NextResponse.json({ success: true, result }, { status: 200 });
  } catch (e) {
    return handleRouteError(e, {
      label: "POST /api/houses/allocated/[id]/prepare-release",
      message: "Failed to prepare register record for release",
    });
  }
}

export const dynamic = "force-dynamic";
