import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { createOrchestrator, type LoopEvent } from "@/lib/loop-orchestrator";
import { scanDirectory, readFile } from "@/lib/files";
import type { FileContext } from "@/lib/claude";

// Store active orchestrators in memory (in production, use Redis)
const orchestrators = new Map<string, ReturnType<typeof createOrchestrator>>();

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { projectId, storyId, action, data } = await request.json();

    // Verify access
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

    if (!project.containerPath) {
      return NextResponse.json(
        { error: "Project path not configured" },
        { status: 400 }
      );
    }

    // Get or create orchestrator
    let orchestrator = orchestrators.get(projectId);
    if (!orchestrator) {
      orchestrator = createOrchestrator(projectId, project.containerPath);
      orchestrators.set(projectId, orchestrator);
    }

    switch (action) {
      case "start": {
        // Gather context files
        const contextFiles = await gatherContextFiles(project.containerPath, data?.contextPaths || []);

        // Start the loop
        const state = await orchestrator.runStory(storyId, contextFiles, data?.autoApprove);

        return NextResponse.json({ success: true, state });
      }

      case "approve_plan": {
        const contextFiles = await gatherContextFiles(project.containerPath, data?.contextPaths || []);
        const state = await orchestrator.continueFromPlanApproval(contextFiles);
        return NextResponse.json({ success: true, state });
      }

      case "approve_code": {
        const state = await orchestrator.continueFromCodeApproval();
        return NextResponse.json({ success: true, state });
      }

      case "approve_commit": {
        const state = await orchestrator.finalizeCommit(data?.message || "Implement story");
        return NextResponse.json({ success: true, state });
      }

      case "skip": {
        await orchestrator.skip();
        return NextResponse.json({ success: true });
      }

      case "pause": {
        orchestrator.pause();
        return NextResponse.json({ success: true });
      }

      case "resume": {
        orchestrator.resume();
        return NextResponse.json({ success: true });
      }

      case "status": {
        const state = orchestrator.getState();
        return NextResponse.json({ state, paused: orchestrator.isPaused() });
      }

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Loop error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}

async function gatherContextFiles(
  projectPath: string,
  specificPaths: string[]
): Promise<FileContext[]> {
  const path = await import("path");
  const contextFiles: FileContext[] = [];

  if (specificPaths.length > 0) {
    // Use specific files
    for (const filePath of specificPaths) {
      try {
        const fullPath = path.join(projectPath, filePath);
        const content = await readFile(fullPath);
        contextFiles.push({ path: filePath, content });
      } catch {
        // Skip files that can't be read
      }
    }
  } else {
    // Auto-gather relevant files
    const files = await scanDirectory(projectPath, 3);

    // Get important files for context
    const importantPatterns = [
      /package\.json$/,
      /tsconfig\.json$/,
      /\.env\.example$/,
      /README\.md$/i,
    ];

    for (const file of flattenFiles(files)) {
      if (file.type === "file") {
        const isImportant = importantPatterns.some((p) => p.test(file.path));
        if (isImportant) {
          try {
            const content = await readFile(file.path);
            const relativePath = path.relative(projectPath, file.path);
            contextFiles.push({ path: relativePath, content });
          } catch {
            // Skip
          }
        }
      }
    }
  }

  return contextFiles;
}

interface FileNode {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: FileNode[];
}

function flattenFiles(
  files: FileNode[]
): Array<{ path: string; type: string }> {
  const result: Array<{ path: string; type: string }> = [];

  function traverse(items: FileNode[]) {
    for (const item of items) {
      result.push({ path: item.path, type: item.type });
      if (item.children) {
        traverse(item.children);
      }
    }
  }

  traverse(files);
  return result;
}
