import { type NextRequest, NextResponse } from "next/server";
import { requireNotDemoMode, requirePermission } from "@/lib/api-auth";
import {
  BadRequestError,
  handleRouteError,
  requireOrgId,
} from "@/lib/api-route";
import {
  commitHouseRegisterImport,
  previewHouseRegisterImport,
  rollbackHouseRegisterImport,
} from "@/lib/occupied-houses/occupied-houses-import";
import { rollbackImportSchema } from "@/lib/occupied-houses/occupied-houses-schemas";
import { ZodError } from "zod";

export async function POST(req: NextRequest) {
  try {
    const demoBlock = requireNotDemoMode();
    if (demoBlock) return demoBlock;

    const requester = await requirePermission(
      "house_queue:manage",
      "house_queue:allocate",
    );
    const organizationId = await requireOrgId();

    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body: unknown = await req.json();
      if (
        body &&
        typeof body === "object" &&
        (body as Record<string, unknown>).action === "rollback"
      ) {
        const parsed = rollbackImportSchema.parse(body);
        const result = await rollbackHouseRegisterImport({
          organizationId,
          batchId: parsed.batchId,
          userId: requester.id ?? null,
        });
        return NextResponse.json(result);
      }
      throw new BadRequestError("Unsupported JSON action.");
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const mode = String(formData.get("mode") ?? "preview");
    const overridesRaw = formData.get("locationOverrides");

    if (!(file instanceof File)) {
      throw new BadRequestError("An .xlsx file is required.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (mode === "preview") {
      const preview = await previewHouseRegisterImport(organizationId, buffer);
      return NextResponse.json({ mode: "preview", preview });
    }

    if (mode === "commit") {
      let locationOverrides: Record<string, string> | undefined;
      if (typeof overridesRaw === "string" && overridesRaw.trim()) {
        const parsedOverrides: unknown = JSON.parse(overridesRaw);
        if (parsedOverrides && typeof parsedOverrides === "object") {
          locationOverrides = parsedOverrides as Record<string, string>;
        }
      }

      const result = await commitHouseRegisterImport({
        organizationId,
        fileName: file.name || "Occupied_Houses.xlsx",
        buffer,
        userId: requester.id ?? null,
        locationOverrides,
      });
      return NextResponse.json({ mode: "commit", result });
    }

    throw new BadRequestError("mode must be 'preview' or 'commit'.");
  } catch (e) {
    if (e instanceof ZodError) {
      return handleRouteError(
        new BadRequestError(e.issues[0]?.message ?? "Invalid import payload"),
        {
          label: "POST /api/houses/allocated/import",
          message: "Invalid import payload",
        },
      );
    }
    return handleRouteError(e, {
      label: "POST /api/houses/allocated/import",
      message: "Failed to process register import",
    });
  }
}
