import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { z } from "zod";
import prisma from "@/lib/prisma";

const DEFAULT_PREFERENCES = {
  locale: "en",
  timezone: "UTC",
  currency: "USD",
  dateFormat: "MM/DD/YYYY",
  numberFormat: "1,234.56",
  pageSize: 20,
  onboardingCompleted: false,
  showRecommendedPopup: true,
  dashboardLayout: null,
  helpDismissed: null,
};

const updateSchema = z.object({
  locale: z.string().min(1).optional(),
  timezone: z.string().min(1).optional(),
  currency: z.string().min(1).optional(),
  dateFormat: z.string().min(1).optional(),
  numberFormat: z.string().min(1).optional(),
  pageSize: z.number().int().min(5).max(200).optional(),
  onboardingCompleted: z.boolean().optional(),
  showRecommendedPopup: z.boolean().optional(),
  dashboardLayout: z.unknown().nullable().optional(),
  helpDismissed: z.unknown().nullable().optional(),
});

const select = {
  locale: true,
  timezone: true,
  currency: true,
  dateFormat: true,
  numberFormat: true,
  pageSize: true,
  onboardingCompleted: true,
  showRecommendedPopup: true,
  dashboardLayout: true,
  helpDismissed: true,
} as const;

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const preferences = await prisma.user_preferences.findUnique({
      where: { userId: session.user.id },
      select,
    });

    return NextResponse.json({ ...DEFAULT_PREFERENCES, ...(preferences ?? {}) });
  } catch (error) {
    console.error("Error fetching preferences:", error);
    return NextResponse.json({ error: "Failed to fetch preferences" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const values = parsed.data;
    if (Object.keys(values).length === 0) {
      return NextResponse.json({ error: "No preferences provided." }, { status: 400 });
    }

    const updated = await prisma.user_preferences.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id, ...(values as Record<string, unknown>) },
      update: values as Record<string, unknown>,
      select,
    } as any);

    return NextResponse.json({ ...DEFAULT_PREFERENCES, ...(updated ?? {}) });
  } catch (error) {
    console.error("Error updating preferences:", error);
    return NextResponse.json({ error: "Failed to update preferences" }, { status: 500 });
  }
}
