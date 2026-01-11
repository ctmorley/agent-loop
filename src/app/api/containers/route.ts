import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getOrCreateContainer,
  getContainerStatus,
  stopContainer,
  removeContainer,
  listContainers,
  isDockerAvailable,
  CONTAINER_TEMPLATES,
} from "@/lib/docker";
import { z } from "zod";

const createContainerSchema = z.object({
  projectId: z.string(),
  template: z.string().optional().default("nodejs"),
});

// GET - List containers or get container status
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check Docker availability
    const dockerAvailable = await isDockerAvailable();
    if (!dockerAvailable) {
      return NextResponse.json(
        { error: "Docker is not available", dockerAvailable: false },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");

    if (projectId) {
      // Get specific container for project
      const project = await db.project.findUnique({
        where: { id: projectId },
      });

      if (!project) {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
      }

      const containerName = `agentloops-${project.id}`;
      const containers = await listContainers();
      const container = containers.find((c) => c.name === containerName);

      return NextResponse.json({
        container: container || null,
        dockerAvailable: true,
      });
    }

    // List all containers
    const containers = await listContainers();
    return NextResponse.json({
      containers,
      dockerAvailable: true,
    });
  } catch (error) {
    console.error("Container list error:", error);
    return NextResponse.json(
      { error: "Failed to list containers" },
      { status: 500 }
    );
  }
}

// POST - Create or start container
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validation = createContainerSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { projectId, template } = validation.data;

    // Check Docker availability
    const dockerAvailable = await isDockerAvailable();
    if (!dockerAvailable) {
      return NextResponse.json(
        { error: "Docker is not available" },
        { status: 503 }
      );
    }

    // Get project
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

    // Check access
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isOrgMember = project.organization.memberships.length > 0;

    if (!isAppAdmin && !isOrgMember) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Get template config
    const templateConfig = CONTAINER_TEMPLATES[template] || CONTAINER_TEMPLATES.generic;

    // Create or get container
    const containerId = await getOrCreateContainer({
      name: project.id,
      image: templateConfig.image!,
      workDir: templateConfig.workDir!,
      hostPath: project.containerPath || undefined,
      env: templateConfig.env,
    });

    // Get container status
    const status = await getContainerStatus(containerId);

    return NextResponse.json({
      containerId,
      status,
    });
  } catch (error) {
    console.error("Container create error:", error);
    return NextResponse.json(
      { error: "Failed to create container" },
      { status: 500 }
    );
  }
}

// DELETE - Stop and remove container
export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");

    if (!projectId) {
      return NextResponse.json(
        { error: "Project ID is required" },
        { status: 400 }
      );
    }

    // Get project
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

    // Check access
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isOrgMember = project.organization.memberships.length > 0;

    if (!isAppAdmin && !isOrgMember) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Find and remove container
    const containers = await listContainers();
    const containerName = `agentloops-${project.id}`;
    const container = containers.find((c) => c.name === containerName);

    if (container) {
      try {
        await stopContainer(container.id);
      } catch {
        // Container may already be stopped
      }
      await removeContainer(container.id);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Container delete error:", error);
    return NextResponse.json(
      { error: "Failed to delete container" },
      { status: 500 }
    );
  }
}
