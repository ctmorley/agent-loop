import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/),
});

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user to check if app admin
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    let organizations;

    if (user?.role === "APP_ADMIN") {
      // App admins see all organizations
      organizations = await db.organization.findMany({
        include: {
          _count: {
            select: {
              projects: true,
              memberships: true,
            },
          },
          memberships: {
            where: { userId: session.user.id },
            select: { role: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    } else {
      // Regular users only see organizations they're members of
      organizations = await db.organization.findMany({
        where: {
          memberships: {
            some: { userId: session.user.id },
          },
        },
        include: {
          _count: {
            select: {
              projects: true,
              memberships: true,
            },
          },
          memberships: {
            where: { userId: session.user.id },
            select: { role: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    }

    // Transform to include role at top level
    const result = organizations.map((org) => ({
      id: org.id,
      name: org.name,
      slug: org.slug,
      role: org.memberships[0]?.role || "VIEWER",
      _count: org._count,
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error("Get organizations error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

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
