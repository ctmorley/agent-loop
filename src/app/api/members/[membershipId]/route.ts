import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const updateSchema = z.object({
  role: z.enum(["MANAGER", "MEMBER"]),
});

interface Props {
  params: Promise<{ membershipId: string }>;
}

export async function PATCH(request: Request, { params }: Props) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { membershipId } = await params;
    const body = await request.json();
    const { role } = updateSchema.parse(body);

    // Get the membership to update
    const targetMembership = await db.membership.findUnique({
      where: { id: membershipId },
    });

    if (!targetMembership) {
      return NextResponse.json(
        { error: "Membership not found" },
        { status: 404 }
      );
    }

    // Check if user has permission
    const userMembership = await db.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId: targetMembership.organizationId,
        role: "MANAGER",
      },
    });

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    if (!userMembership && user?.role !== "APP_ADMIN") {
      return NextResponse.json(
        { error: "You don't have permission to update members" },
        { status: 403 }
      );
    }

    // Can't change your own role
    if (targetMembership.userId === session.user.id) {
      return NextResponse.json(
        { error: "You cannot change your own role" },
        { status: 400 }
      );
    }

    // Update membership
    const updated = await db.membership.update({
      where: { id: membershipId },
      data: { role },
    });

    return NextResponse.json({ membership: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    console.error("Update membership error:", error);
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

    const { membershipId } = await params;

    // Get the membership to delete
    const targetMembership = await db.membership.findUnique({
      where: { id: membershipId },
    });

    if (!targetMembership) {
      return NextResponse.json(
        { error: "Membership not found" },
        { status: 404 }
      );
    }

    // Check if user has permission
    const userMembership = await db.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId: targetMembership.organizationId,
        role: "MANAGER",
      },
    });

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    if (!userMembership && user?.role !== "APP_ADMIN") {
      return NextResponse.json(
        { error: "You don't have permission to remove members" },
        { status: 403 }
      );
    }

    // Can't remove yourself
    if (targetMembership.userId === session.user.id) {
      return NextResponse.json(
        { error: "You cannot remove yourself from the organization" },
        { status: 400 }
      );
    }

    // Delete membership
    await db.membership.delete({
      where: { id: membershipId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete membership error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
