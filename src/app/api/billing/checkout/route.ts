import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { createCheckoutSession, type PlanType } from "@/lib/stripe";
import { z } from "zod";

const checkoutSchema = z.object({
  orgId: z.string(),
  plan: z.enum(["STARTER", "PRO", "ENTERPRISE"]),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validation = checkoutSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { orgId, plan } = validation.data;

    // Verify user is manager of org
    const membership = await db.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: session.user.id,
          organizationId: orgId,
        },
      },
      include: { organization: true },
    });

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isManager = membership?.role === "MANAGER";

    if (!isAppAdmin && !isManager) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const organization = membership?.organization;
    if (!organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    // Create success and cancel URLs
    const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
    const successUrl = `${baseUrl}/org/${organization.slug}/settings?billing=success`;
    const cancelUrl = `${baseUrl}/org/${organization.slug}/settings?billing=canceled`;

    const checkoutUrl = await createCheckoutSession(
      orgId,
      plan as PlanType,
      successUrl,
      cancelUrl
    );

    return NextResponse.json({ url: checkoutUrl });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
