import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { setSpendingLimit } from "@/lib/stripe";
import { z } from "zod";

const limitSchema = z.object({
  orgId: z.string(),
  limit: z.number().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validation = limitSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { orgId, limit } = validation.data;

    // Verify user is manager of org
    const membership = await db.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: session.user.id,
          organizationId: orgId,
        },
      },
    });

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isManager = membership?.role === "MANAGER";

    if (!isAppAdmin && !isManager) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    await setSpendingLimit(orgId, limit);

    return NextResponse.json({ success: true, limit });
  } catch (error) {
    console.error("Spending limit error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
