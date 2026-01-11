import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { generatePrdResponse, ChatMessage } from "@/lib/claude";
import { canMakeApiCall, trackApiUsage } from "@/lib/usage";
import { z } from "zod";

const chatSchema = z.object({
  projectId: z.string(),
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string(),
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
    const validation = chatSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { projectId, messages } = validation.data;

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

    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isOrgMember = project.organization.memberships.length > 0;

    if (!isAppAdmin && !isOrgMember) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Check usage limits before API call
    const usageCheck = await canMakeApiCall(
      project.organizationId,
      4000 // Estimated tokens for PRD chat
    );
    if (!usageCheck.allowed) {
      return NextResponse.json(
        { error: usageCheck.reason || "Usage limit exceeded" },
        { status: 429 }
      );
    }

    // Filter out the initial assistant message if present (it's our prompt, not from Claude)
    const conversationMessages = messages.filter(
      (m: ChatMessage, i: number) => !(i === 0 && m.role === "assistant")
    );

    // Generate response from Claude
    const result = await generatePrdResponse(conversationMessages);

    // Track API usage
    await trackApiUsage(
      {
        organizationId: project.organizationId,
        projectId,
      },
      result.usage.inputTokens,
      result.usage.outputTokens,
      result.usage.model
    );

    // If stories were generated, create them in the database
    let storiesCreated = false;
    if (result.stories && result.stories.length > 0) {
      // Get current max priority
      const maxPriorityStory = await db.story.findFirst({
        where: { projectId },
        orderBy: { priority: "desc" },
        select: { priority: true },
      });
      let currentPriority = (maxPriorityStory?.priority || 0) + 1;

      // Create stories
      await db.$transaction(
        result.stories.map((story) =>
          db.story.create({
            data: {
              projectId,
              title: story.title,
              description: story.description,
              acceptanceCriteria: story.acceptanceCriteria,
              priority: currentPriority++,
            },
          })
        )
      );

      storiesCreated = true;
    }

    return NextResponse.json({
      message: result.message,
      storiesCreated,
      storiesCount: result.stories?.length || 0,
    });
  } catch (error) {
    console.error("PRD chat error:", error);
    return NextResponse.json(
      { error: "Failed to process request" },
      { status: 500 }
    );
  }
}
