import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { scanDirectory, pathExists } from "@/lib/files";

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
        { error: "Project ID is required" },
        { status: 400 }
      );
    }

    // Get project and verify access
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

    // Get project path (containerPath or default)
    const projectPath = project.containerPath;

    if (!projectPath) {
      return NextResponse.json(
        { error: "Project path not configured" },
        { status: 400 }
      );
    }

    // Check if path exists
    const exists = await pathExists(projectPath);
    if (!exists) {
      return NextResponse.json(
        { error: "Project directory not found" },
        { status: 404 }
      );
    }

    // Scan directory
    const files = await scanDirectory(projectPath, 5);

    return NextResponse.json({
      rootPath: projectPath,
      files,
    });
  } catch (error) {
    console.error("File tree error:", error);
    return NextResponse.json(
      { error: "Failed to load file tree" },
      { status: 500 }
    );
  }
}
