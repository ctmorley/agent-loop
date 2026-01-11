import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getOrCreateContainer } from "@/lib/docker";
import {
  runAllQualityGates,
  runQualityGate,
  detectProjectType,
  getQualityGatesForType,
  quickLint,
  runTests,
  createQualityGate,
} from "@/lib/quality-gates";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");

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

    // Detect project type and return available gates
    const projectType = await detectProjectType(containerId, "/app");
    const gates = getQualityGatesForType(projectType);

    return NextResponse.json({
      projectType,
      gates: gates.map((g) => ({
        name: g.name,
        command: g.command.join(" "),
        optional: g.optional || false,
      })),
    });
  } catch (error) {
    console.error("Quality GET error:", error);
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

    const { projectId, action, gateName, customCommand } = await request.json();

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
      case "run-all": {
        const projectType = await detectProjectType(containerId, workDir);
        const gates = getQualityGatesForType(projectType);

        const { results, allPassed, requiredPassed } = await runAllQualityGates(
          containerId,
          workDir,
          gates
        );

        // Log results
        await db.progressEntry.create({
          data: {
            projectId,
            userId: session.user.id,
            type: "CHECKPOINT",
            content: JSON.stringify({
              action: "quality_check",
              results: results.map((r) => ({
                name: r.name,
                passed: r.passed,
                duration: r.duration,
              })),
              allPassed,
              requiredPassed,
            }),
          },
        });

        return NextResponse.json({ results, allPassed, requiredPassed });
      }

      case "run-single": {
        if (!gateName) {
          return NextResponse.json(
            { error: "Gate name required" },
            { status: 400 }
          );
        }

        const projectType = await detectProjectType(containerId, workDir);
        const gates = getQualityGatesForType(projectType);
        const gate = gates.find((g) => g.name === gateName);

        if (!gate) {
          return NextResponse.json(
            { error: "Gate not found" },
            { status: 404 }
          );
        }

        const result = await runQualityGate(containerId, workDir, gate);
        return NextResponse.json(result);
      }

      case "run-custom": {
        if (!customCommand) {
          return NextResponse.json(
            { error: "Custom command required" },
            { status: 400 }
          );
        }

        const gate = createQualityGate(
          "Custom Check",
          customCommand,
          { optional: true }
        );

        const result = await runQualityGate(containerId, workDir, gate);
        return NextResponse.json(result);
      }

      case "quick-lint": {
        const projectType = await detectProjectType(containerId, workDir);
        const result = await quickLint(containerId, workDir, projectType);

        if (!result) {
          return NextResponse.json(
            { error: "No lint command for this project type" },
            { status: 400 }
          );
        }

        return NextResponse.json(result);
      }

      case "run-tests": {
        const projectType = await detectProjectType(containerId, workDir);
        const result = await runTests(containerId, workDir, projectType);

        if (!result) {
          return NextResponse.json(
            { error: "No test command for this project type" },
            { status: 400 }
          );
        }

        return NextResponse.json(result);
      }

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Quality POST error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
