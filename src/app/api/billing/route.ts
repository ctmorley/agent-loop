import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getSubscription,
  checkUsageLimit,
  getUsageStats,
  SUBSCRIPTION_PLANS,
} from "@/lib/stripe";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get("orgId");
    const action = searchParams.get("action") || "subscription";

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID required" },
        { status: 400 }
      );
    }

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

    switch (action) {
      case "subscription": {
        const subscription = await getSubscription(orgId);
        const usage = await checkUsageLimit(orgId);

        return NextResponse.json({
          subscription,
          usage,
          plans: SUBSCRIPTION_PLANS,
        });
      }

      case "usage": {
        const startDate = searchParams.get("startDate")
          ? new Date(searchParams.get("startDate")!)
          : undefined;
        const endDate = searchParams.get("endDate")
          ? new Date(searchParams.get("endDate")!)
          : undefined;

        const stats = await getUsageStats(orgId, startDate, endDate);
        return NextResponse.json(stats);
      }

      case "plans": {
        return NextResponse.json({ plans: SUBSCRIPTION_PLANS });
      }

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Billing GET error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
