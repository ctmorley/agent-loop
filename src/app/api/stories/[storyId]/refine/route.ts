import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { refineStory } from "@/lib/claude";
import { canMakeApiCall, trackApiUsage } from "@/lib/usage";
import { z } from "zod";

interface RouteParams {
  params: Promise<{ storyId: string }>;
}

const refineSchema = z.object({
  feedback: z.string().min(1, "Feedback is required"),
});

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { storyId } = await params;
    const body = await request.json();
    const validation = refineSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { feedback } = validation.data;

    // Find story and check access
    const story = await db.story.findUnique({
      where: { id: storyId },
      include: {
        project: {
          include: {
            organization: {
              include: {
                memberships: {
                  where: { userId: session.user.id },
                },
              },
            },
          },
        },
      },
    });

    if (!story) {
      return NextResponse.json({ error: "Story not found" }, { status: 404 });
    }

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isOrgMember = story.project.organization.memberships.length > 0;

    if (!isAppAdmin && !isOrgMember) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Check usage limits before API call
    const usageCheck = await canMakeApiCall(
      story.project.organizationId,
      1000 // Estimated tokens for story refinement
    );
    if (!usageCheck.allowed) {
      return NextResponse.json(
        { error: usageCheck.reason || "Usage limit exceeded" },
        { status: 429 }
      );
    }

    // Call Claude to refine the story
    const refined = await refineStory(
      {
        title: story.title,
        description: story.description,
        acceptanceCriteria: story.acceptanceCriteria,
      },
      feedback
    );

    // Track API usage
    await trackApiUsage(
      {
        organizationId: story.project.organizationId,
        projectId: story.projectId,
        storyId: story.id,
      },
      refined.usage.inputTokens,
      refined.usage.outputTokens,
      refined.usage.model
    );

    // Update the story with refined content
    const updatedStory = await db.story.update({
      where: { id: storyId },
      data: {
        title: refined.title,
        description: refined.description,
        acceptanceCriteria: refined.acceptanceCriteria,
      },
    });

    return NextResponse.json(updatedStory);
  } catch (error) {
    console.error("Story refinement error:", error);
    return NextResponse.json(
      { error: "Failed to refine story" },
      { status: 500 }
    );
  }
}
