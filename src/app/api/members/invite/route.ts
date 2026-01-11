import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["MANAGER", "MEMBER"]),
  organizationId: z.string(),
});

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { email, role, organizationId } = inviteSchema.parse(body);

    // Check if user has permission to invite
    const membership = await db.membership.findFirst({
      where: {
        userId: session.user.id,
        organizationId,
        role: "MANAGER",
      },
    });

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    if (!membership && user?.role !== "APP_ADMIN") {
      return NextResponse.json(
        { error: "You don't have permission to invite members" },
        { status: 403 }
      );
    }

    // Find the user to invite
    const invitee = await db.user.findUnique({
      where: { email },
    });

    if (!invitee) {
      return NextResponse.json(
        { error: "No user found with this email. They need to register first." },
        { status: 404 }
      );
    }

    // Check if already a member
    const existingMembership = await db.membership.findFirst({
      where: {
        userId: invitee.id,
        organizationId,
      },
    });

    if (existingMembership) {
      return NextResponse.json(
        { error: "This user is already a member of the organization" },
        { status: 400 }
      );
    }

    // Create membership
    const newMembership = await db.membership.create({
      data: {
        userId: invitee.id,
        organizationId,
        role,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return NextResponse.json({ membership: newMembership }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    console.error("Invite error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
