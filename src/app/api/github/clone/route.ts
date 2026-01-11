import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getGitHubToken,
  getAuthenticatedCloneUrl,
  parseGitHubUrl,
  checkRepoAccess,
  getRepository,
} from "@/lib/github";
import { getOrCreateContainer, execInContainer } from "@/lib/docker";
import { z } from "zod";

const cloneSchema = z.object({
  projectId: z.string(),
  repoUrl: z.string(),
  branch: z.string().optional(),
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
    const validation = cloneSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { projectId, repoUrl, branch } = validation.data;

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

    // Parse and validate GitHub URL
    const parsed = parseGitHubUrl(repoUrl);
    if (!parsed) {
      return NextResponse.json(
        { error: "Invalid GitHub URL" },
        { status: 400 }
      );
    }

    // Check repo access
    const access = await checkRepoAccess(token, parsed.owner, parsed.repo);
    if (!access.hasAccess) {
      return NextResponse.json(
        { error: "Repository not found or no access" },
        { status: 404 }
      );
    }

    // Get repo info
    const repo = await getRepository(token, parsed.owner, parsed.repo);

    // Get or create container
    const containerId = await getOrCreateContainer({
      name: `project-${projectId}`,
      image: "node:20-alpine", // Default image with git
      workDir: "/app",
      hostPath: project.containerPath || undefined,
    });

    // Install git if not present (alpine)
    await execInContainer(containerId, ["apk", "add", "--no-cache", "git"], "/app");

    // Clone the repository
    const cloneUrl = getAuthenticatedCloneUrl(token, parsed.owner, parsed.repo);
    const cloneBranch = branch || repo.default_branch;

    // Remove existing files if any
    await execInContainer(containerId, ["sh", "-c", "rm -rf /app/* /app/.*"], "/");

    // Clone
    const cloneResult = await execInContainer(
      containerId,
      [
        "git",
        "clone",
        "--branch",
        cloneBranch,
        "--single-branch",
        cloneUrl,
        "/app",
      ],
      "/"
    );

    if (cloneResult.exitCode !== 0) {
      return NextResponse.json(
        { error: `Clone failed: ${cloneResult.stderr}` },
        { status: 500 }
      );
    }

    // Configure git user
    await execInContainer(
      containerId,
      ["git", "config", "user.name", session.user.name || "Agent Loop"],
      "/app"
    );
    await execInContainer(
      containerId,
      ["git", "config", "user.email", session.user.email || "bot@agentloop.dev"],
      "/app"
    );

    // Update project with git URL
    await db.project.update({
      where: { id: projectId },
      data: { gitUrl: repoUrl },
    });

    // Log the action
    await db.progressEntry.create({
      data: {
        projectId,
        userId: session.user.id,
        type: "CHECKPOINT",
        content: JSON.stringify({
          action: "github_clone",
          repo: repo.full_name,
          branch: cloneBranch,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      repo: {
        name: repo.name,
        full_name: repo.full_name,
        default_branch: repo.default_branch,
        language: repo.language,
      },
      branch: cloneBranch,
      canPush: access.canPush,
    });
  } catch (error) {
    console.error("GitHub clone error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
