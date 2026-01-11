import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/),
});

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only app admins can create organizations
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    if (user?.role !== "APP_ADMIN") {
      return NextResponse.json(
        { error: "Only administrators can create organizations" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { name, slug } = createSchema.parse(body);

    // Check if slug is already taken
    const existing = await db.organization.findUnique({
      where: { slug },
    });

    if (existing) {
      return NextResponse.json(
        { error: "This URL slug is already taken" },
        { status: 400 }
      );
    }

    // Create organization with the admin as a manager
    const organization = await db.organization.create({
      data: {
        name,
        slug,
        memberships: {
          create: {
            userId: session.user.id,
            role: "MANAGER",
          },
        },
        subscription: {
          create: {
            stripeCustomerId: `temp_${Date.now()}`, // Placeholder until Stripe is set up
            plan: "FREE",
            status: "ACTIVE",
            includedTokens: 50000,
            usedTokens: 0,
          },
        },
      },
      include: {
        memberships: true,
        subscription: true,
      },
    });

    return NextResponse.json({ organization }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    console.error("Create organization error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
