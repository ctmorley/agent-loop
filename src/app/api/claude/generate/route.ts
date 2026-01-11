import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  generateCode,
  FileContext,
  fitContextToBudget,
  ImplementationPlan,
} from "@/lib/claude";
import { readFile, getLanguageFromExtension } from "@/lib/files";
import { canMakeApiCall, trackApiUsage } from "@/lib/usage";
import { z } from "zod";
import path from "path";

const generateSchema = z.object({
  storyId: z.string(),
  contextFiles: z.array(z.string()).optional(),
  usePlan: z.boolean().optional().default(true),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validation = generateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { storyId, contextFiles, usePlan } = validation.data;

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
      8000 // Estimated tokens for code generation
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

    // Parse existing plan if available
    let plan: ImplementationPlan | undefined;
    if (usePlan && story.implementation) {
      try {
        plan = JSON.parse(story.implementation);
      } catch {
        // Invalid plan JSON
      }
    }

    // Generate code
    const result = await generateCode(
      {
        title: story.title,
        description: story.description,
        acceptanceCriteria: story.acceptanceCriteria,
      },
      fittedContext,
      plan
    );

    // Track API usage
    await trackApiUsage(
      {
        organizationId: story.project.organizationId,
        projectId: story.projectId,
        storyId: story.id,
      },
      result.usage.inputTokens,
      result.usage.outputTokens,
      result.usage.model
    );

    return NextResponse.json({
      changes: result.changes,
      summary: result.summary,
      contextFilesUsed: fittedContext.length,
      usage: result.usage,
    });
  } catch (error) {
    console.error("Code generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate code" },
      { status: 500 }
    );
  }
}
