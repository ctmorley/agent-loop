import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getGitHubToken,
  parseGitHubUrl,
  createPullRequest,
  listPullRequests,
  getRepository,
  createBranch,
  getDefaultBranchSha,
  getAuthenticatedCloneUrl,
} from "@/lib/github";
import { getOrCreateContainer, execInContainer } from "@/lib/docker";
import { z } from "zod";

const createPRSchema = z.object({
  projectId: z.string(),
  title: z.string(),
  body: z.string(),
  head: z.string(), // Branch with changes
  base: z.string().optional(), // Target branch (defaults to default branch)
  draft: z.boolean().optional(),
});

const createBranchSchema = z.object({
  projectId: z.string(),
  branchName: z.string(),
  pushExisting: z.boolean().optional(), // Push existing local commits
});

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getGitHubToken(session.user.id);
    if (!token) {
      return NextResponse.json(
        { error: "GitHub not connected" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");
    const state = searchParams.get("state") as "open" | "closed" | "all" | null;

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID required" },
        { status: 400 }
      );
    }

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

    if (!project.gitUrl) {
      return NextResponse.json(
        { error: "Project not connected to GitHub" },
        { status: 400 }
      );
    }

    const parsed = parseGitHubUrl(project.gitUrl);
    if (!parsed) {
      return NextResponse.json(
        { error: "Invalid GitHub URL" },
        { status: 400 }
      );
    }

    const prs = await listPullRequests(token, parsed.owner, parsed.repo, {
      state: state || "open",
    });

    return NextResponse.json({ prs });
  } catch (error) {
    console.error("GitHub PR list error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getGitHubToken(session.user.id);
    if (!token) {
      return NextResponse.json(
        { error: "GitHub not connected" },
        { status: 403 }
      );
    }

    const body = await request.json();

    // Check if this is a branch creation or PR creation
    if (body.branchName) {
      return handleCreateBranch(session.user.id, token, body);
    }

    const validation = createPRSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { projectId, title, body: prBody, head, base, draft } = validation.data;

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

    const parsed = parseGitHubUrl(project.gitUrl);
    if (!parsed) {
      return NextResponse.json(
        { error: "Invalid GitHub URL" },
        { status: 400 }
      );
    }

    // Get default branch if base not specified
    let targetBase = base;
    if (!targetBase) {
      const repo = await getRepository(token, parsed.owner, parsed.repo);
      targetBase = repo.default_branch;
    }

    // Create the PR
    const pr = await createPullRequest(token, {
      owner: parsed.owner,
      repo: parsed.repo,
      title,
      body: prBody,
      head,
      base: targetBase,
      draft,
    });

    // Log the action
    await db.progressEntry.create({
      data: {
        projectId,
        userId: session.user.id,
        type: "CHECKPOINT",
        content: JSON.stringify({
          action: "github_pr_created",
          prNumber: pr.number,
          title,
          head,
          base: targetBase,
          url: pr.html_url,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      pr: {
        number: pr.number,
        title: pr.title,
        url: pr.html_url,
        state: pr.state,
      },
    });
  } catch (error) {
    console.error("GitHub PR create error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}

async function handleCreateBranch(
  userId: string,
  token: string,
  body: unknown
) {
  const validation = createBranchSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error.issues[0]?.message || "Invalid input" },
      { status: 400 }
    );
  }

  const { projectId, branchName, pushExisting } = validation.data;

  // Verify project access
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      organization: {
        include: {
          memberships: {
            where: { userId },
          },
        },
      },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  if (!project.gitUrl) {
    return NextResponse.json(
      { error: "Project not connected to GitHub" },
      { status: 400 }
    );
  }

  const parsed = parseGitHubUrl(project.gitUrl);
  if (!parsed) {
    return NextResponse.json(
      { error: "Invalid GitHub URL" },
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

  // Create local branch
  const checkoutResult = await execInContainer(
    containerId,
    ["git", "checkout", "-b", branchName],
    "/app"
  );

  if (checkoutResult.exitCode !== 0) {
    // Branch might already exist locally, try to switch to it
    const switchResult = await execInContainer(
      containerId,
      ["git", "checkout", branchName],
      "/app"
    );

    if (switchResult.exitCode !== 0) {
      return NextResponse.json(
        { error: `Failed to create/switch branch: ${switchResult.stderr}` },
        { status: 500 }
      );
    }
  }

  // Push the branch if requested
  if (pushExisting) {
    const cloneUrl = getAuthenticatedCloneUrl(token, parsed.owner, parsed.repo);

    // Set authenticated remote
    await execInContainer(
      containerId,
      ["git", "remote", "set-url", "origin", cloneUrl],
      "/app"
    );

    // Push branch
    const pushResult = await execInContainer(
      containerId,
      ["git", "push", "-u", "origin", branchName],
      "/app"
    );

    // Clear authenticated URL
    await execInContainer(
      containerId,
      ["git", "remote", "set-url", "origin", project.gitUrl],
      "/app"
    );

    if (pushResult.exitCode !== 0) {
      return NextResponse.json(
        { error: `Failed to push branch: ${pushResult.stderr}` },
        { status: 500 }
      );
    }
  }

  // Log the action
  await db.progressEntry.create({
    data: {
      projectId,
      userId,
      type: "CHECKPOINT",
      content: JSON.stringify({
        action: "github_branch_created",
        branch: branchName,
        pushed: pushExisting || false,
      }),
    },
  });

  return NextResponse.json({
    success: true,
    branch: branchName,
    pushed: pushExisting || false,
  });
}
