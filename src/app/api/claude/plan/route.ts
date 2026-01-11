import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  generateImplementationPlan,
  FileContext,
  fitContextToBudget,
} from "@/lib/claude";
import { readFile, getLanguageFromExtension } from "@/lib/files";
import { canMakeApiCall, trackApiUsage } from "@/lib/usage";
import { z } from "zod";
import path from "path";

const planSchema = z.object({
  storyId: z.string(),
  contextFiles: z.array(z.string()).optional(), // File paths to include
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validation = planSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { storyId, contextFiles } = validation.data;

    // Get story with project info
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

    // Check access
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
      4000 // Estimated tokens for plan generation
    );
    if (!usageCheck.allowed) {
      return NextResponse.json(
        { error: usageCheck.reason || "Usage limit exceeded" },
        { status: 429 }
      );
    }

    // Load context files
    const context: FileContext[] = [];

    if (contextFiles && contextFiles.length > 0 && story.project.containerPath) {
      for (const filePath of contextFiles) {
        try {
          // Security: ensure file is within project
          const normalizedPath = path.normalize(filePath);
          const projectPath = path.normalize(story.project.containerPath);

          if (!normalizedPath.startsWith(projectPath)) {
            continue;
          }

          const content = await readFile(normalizedPath);
          const ext = path.extname(normalizedPath).slice(1);

          context.push({
            path: normalizedPath.replace(projectPath, "").replace(/^\//, ""),
            content,
            language: getLanguageFromExtension(ext),
          });
        } catch {
          // Skip files that can't be read
        }
      }
    }

    // Fit context to budget
    const fittedContext = fitContextToBudget(context);

    // Generate plan
    const result = await generateImplementationPlan(
      {
        title: story.title,
        description: story.description,
        acceptanceCriteria: story.acceptanceCriteria,
      },
      fittedContext
    );

    // Extract plan and usage
    const { usage, ...plan } = result;

    // Track API usage
    await trackApiUsage(
      {
        organizationId: story.project.organizationId,
        projectId: story.projectId,
        storyId: story.id,
      },
      usage.inputTokens,
      usage.outputTokens,
      usage.model
    );

    // Store plan on story
    await db.story.update({
      where: { id: storyId },
      data: {
        implementation: JSON.stringify(plan),
      },
    });

    return NextResponse.json({
      plan,
      contextFilesUsed: fittedContext.length,
      usage,
    });
  } catch (error) {
    console.error("Plan generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate plan" },
      { status: 500 }
    );
  }
}
