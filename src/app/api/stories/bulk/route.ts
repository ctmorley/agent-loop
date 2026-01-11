import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const bulkCreateSchema = z.object({
  projectId: z.string(),
  stories: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string(),
      acceptanceCriteria: z.array(z.string()).optional().default([]),
      priority: z.number().optional(),
    })
  ),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validation = bulkCreateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { projectId, stories } = validation.data;

    // Verify project access
    const project = await db.project.findUnique({
      where: { id: projectId },
      include: {
        organization: {
          include: {
            memberships: {
              where: { userId: session.user.id },
            },
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check if user is member of the organization
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isOrgMember = project.organization.memberships.length > 0;

    if (!isAppAdmin && !isOrgMember) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Get current max priority
    const maxPriorityStory = await db.story.findFirst({
      where: { projectId },
      orderBy: { priority: "desc" },
      select: { priority: true },
    });
    let currentPriority = (maxPriorityStory?.priority || 0) + 1;

    // Create stories
    const createdStories = await db.$transaction(
      stories.map((story) =>
        db.story.create({
          data: {
            projectId,
            title: story.title,
            description: story.description,
            acceptanceCriteria: story.acceptanceCriteria,
            priority: story.priority ?? currentPriority++,
          },
        })
      )
    );

    return NextResponse.json({
      success: true,
      count: createdStories.length,
      stories: createdStories,
    });
  } catch (error) {
    console.error("Bulk story creation error:", error);
    return NextResponse.json(
      { error: "Failed to create stories" },
      { status: 500 }
    );
  }
}
