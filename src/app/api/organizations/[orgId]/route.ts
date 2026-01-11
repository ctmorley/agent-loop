import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/).optional(),
});

interface Props {
  params: Promise<{ orgId: string }>;
}

export async function PATCH(request: Request, { params }: Props) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { orgId } = await params;
    const body = await request.json();
    const data = updateSchema.parse(body);

    // Check if user has permission
    const membership = await db.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId: orgId,
        role: "MANAGER",
      },
    });

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    if (!membership && user?.role !== "APP_ADMIN") {
      return NextResponse.json(
        { error: "You don't have permission to update this organization" },
        { status: 403 }
      );
    }

    // Check if slug is already taken
    if (data.slug) {
      const existing = await db.organization.findFirst({
        where: {
          slug: data.slug,
          NOT: { id: orgId },
        },
      });

      if (existing) {
        return NextResponse.json(
          { error: "This URL slug is already taken" },
          { status: 400 }
        );
      }
    }

    // Update organization
    const updated = await db.organization.update({
      where: { id: orgId },
      data,
    });

    return NextResponse.json({ organization: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    console.error("Update organization error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, { params }: Props) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { orgId } = await params;

    // Only app admins can delete organizations
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    // Or managers of the org
    const membership = await db.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId: orgId,
        role: "MANAGER",
      },
    });

    if (!membership && user?.role !== "APP_ADMIN") {
      return NextResponse.json(
        { error: "You don't have permission to delete this organization" },
        { status: 403 }
      );
    }

    // Delete organization (cascade will handle related records)
    await db.organization.delete({
      where: { id: orgId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete organization error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
