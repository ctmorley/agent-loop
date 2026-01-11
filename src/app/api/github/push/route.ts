import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getGitHubToken,
  getAuthenticatedCloneUrl,
  parseGitHubUrl,
} from "@/lib/github";
import { getOrCreateContainer, execInContainer } from "@/lib/docker";
import { z } from "zod";

const pushSchema = z.object({
  projectId: z.string(),
  branch: z.string().optional(),
  force: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getGitHubToken(session.user.id);
    if (!token) {
      return NextResponse.json(
        { error: "GitHub not connected. Please sign in with GitHub." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validation = pushSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { projectId, branch, force } = validation.data;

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

    if (!project.gitUrl) {
      return NextResponse.json(
        { error: "Project not connected to GitHub" },
        { status: 400 }
      );
    }

    // Parse GitHub URL
    const parsed = parseGitHubUrl(project.gitUrl);
    if (!parsed) {
      return NextResponse.json(
        { error: "Invalid GitHub URL in project" },
        { status: 400 }
      );
    }

    // Get container
    const containerId = await getOrCreateContainer({
      name: `project-${projectId}`,
      image: "node:20-alpine",
      workDir: "/app",
      hostPath: project.containerPath || undefined,
    });

    // Set up authenticated remote URL
    const cloneUrl = getAuthenticatedCloneUrl(token, parsed.owner, parsed.repo);
    await execInContainer(
      containerId,
      ["git", "remote", "set-url", "origin", cloneUrl],
      "/app"
    );

    // Get current branch if not specified
    let targetBranch = branch;
    if (!targetBranch) {
      const branchResult = await execInContainer(
        containerId,
        ["git", "rev-parse", "--abbrev-ref", "HEAD"],
        "/app"
      );
      targetBranch = branchResult.stdout.trim();
    }

    // Push changes
    const pushArgs = ["git", "push", "origin", targetBranch];
    if (force) {
      pushArgs.splice(2, 0, "--force");
    }

    const pushResult = await execInContainer(containerId, pushArgs, "/app");

    // Clear the authenticated URL from remote (security)
    await execInContainer(
      containerId,
      ["git", "remote", "set-url", "origin", project.gitUrl],
      "/app"
    );

    if (pushResult.exitCode !== 0) {
      return NextResponse.json(
        { error: `Push failed: ${pushResult.stderr}` },
        { status: 500 }
      );
    }

    // Log the action
    await db.progressEntry.create({
      data: {
        projectId,
        userId: session.user.id,
        type: "CHECKPOINT",
        content: JSON.stringify({
          action: "github_push",
          branch: targetBranch,
          force: force || false,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      branch: targetBranch,
      output: pushResult.stdout || pushResult.stderr,
    });
  } catch (error) {
    console.error("GitHub push error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
