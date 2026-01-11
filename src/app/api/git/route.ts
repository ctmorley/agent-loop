import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getOrCreateContainer } from "@/lib/docker";
import {
  gitStatus,
  gitLog,
  gitDiff,
  gitDiffStaged,
  gitAdd,
  gitCommit,
  gitBranch,
  gitCheckout,
  gitReset,
  isGitRepo,
  gitInit,
  gitConfig,
} from "@/lib/git";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");
    const action = searchParams.get("action") || "status";

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID required" },
        { status: 400 }
      );
    }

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

    // Get container
    const containerId = await getOrCreateContainer({
      name: `project-${projectId}`,
      image: "node:20-alpine",
      workDir: "/app",
      hostPath: project.containerPath,
    });

    const workDir = "/app";

    switch (action) {
      case "status": {
        const status = await gitStatus(containerId, workDir);
        return NextResponse.json(status);
      }

      case "log": {
        const limit = parseInt(searchParams.get("limit") || "10");
        const log = await gitLog(containerId, workDir, limit);
        return NextResponse.json(log);
      }

      case "diff": {
        const staged = searchParams.get("staged") === "true";
        const diff = staged
          ? await gitDiffStaged(containerId, workDir)
          : await gitDiff(containerId, workDir);
        return NextResponse.json(diff);
      }

      case "is-repo": {
        const isRepo = await isGitRepo(containerId, workDir);
        return NextResponse.json({ isRepo });
      }

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Git GET error:", error);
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

    const { projectId, action, data } = await request.json();

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID required" },
        { status: 400 }
      );
    }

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

    // Get container
    const containerId = await getOrCreateContainer({
      name: `project-${projectId}`,
      image: "node:20-alpine",
      workDir: "/app",
      hostPath: project.containerPath,
    });

    const workDir = "/app";

    switch (action) {
      case "init": {
        await gitInit(containerId, workDir);
        await gitConfig(
          containerId,
          workDir,
          data?.name || "Agent Loop",
          data?.email || "bot@agentloop.dev"
        );
        return NextResponse.json({ success: true });
      }

      case "add": {
        const files = data?.files || ["."];
        const result = await gitAdd(containerId, workDir, files);
        return NextResponse.json({
          success: result.exitCode === 0,
          output: result.stdout,
          error: result.stderr,
        });
      }

      case "commit": {
        const message = data?.message;
        if (!message) {
          return NextResponse.json(
            { error: "Commit message required" },
            { status: 400 }
          );
        }

        // Stage all if requested
        if (data?.stageAll) {
          await gitAdd(containerId, workDir, ["."]);
        }

        const result = await gitCommit(containerId, workDir, message);

        // Log the commit
        await db.progressEntry.create({
          data: {
            projectId,
            userId: session.user.id,
            type: "CHECKPOINT",
            content: JSON.stringify({
              action: "commit",
              message,
              output: result.stdout,
            }),
          },
        });

        return NextResponse.json({
          success: result.exitCode === 0,
          output: result.stdout,
          error: result.stderr,
        });
      }

      case "branch": {
        const branchName = data?.name;
        if (!branchName) {
          return NextResponse.json(
            { error: "Branch name required" },
            { status: 400 }
          );
        }

        const result = await gitBranch(containerId, workDir, branchName);
        return NextResponse.json({
          success: result.exitCode === 0,
          output: result.stdout,
          error: result.stderr,
        });
      }

      case "checkout": {
        const branchName = data?.branch;
        if (!branchName) {
          return NextResponse.json(
            { error: "Branch name required" },
            { status: 400 }
          );
        }

        const result = await gitCheckout(containerId, workDir, branchName);
        return NextResponse.json({
          success: result.exitCode === 0,
          output: result.stdout,
          error: result.stderr,
        });
      }

      case "reset": {
        const commitSha = data?.sha;
        if (!commitSha) {
          return NextResponse.json(
            { error: "Commit SHA required" },
            { status: 400 }
          );
        }

        const result = await gitReset(
          containerId,
          workDir,
          commitSha,
          data?.hard || false
        );

        // Log the reset
        await db.progressEntry.create({
          data: {
            projectId,
            userId: session.user.id,
            type: "CHECKPOINT",
            content: JSON.stringify({
              action: "reset",
              sha: commitSha,
              hard: data?.hard || false,
            }),
          },
        });

        return NextResponse.json({
          success: result.exitCode === 0,
          output: result.stdout,
          error: result.stderr,
        });
      }

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Git POST error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
