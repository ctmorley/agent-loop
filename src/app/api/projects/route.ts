import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  template: z.string().nullable().optional(),
  organizationId: z.string(),
});

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { name, description, template, organizationId } = createSchema.parse(body);

    // Check if user has permission (manager or admin)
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
        { error: "You don't have permission to create projects" },
        { status: 403 }
      );
    }

    // Create project
    const project = await db.project.create({
      data: {
        name,
        description,
        template,
        organizationId,
        status: "ACTIVE",
        members: {
          create: {
            userId: session.user.id,
            role: "OWNER",
          },
        },
      },
      include: {
        organization: true,
        members: true,
      },
    });

    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    console.error("Create project error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
