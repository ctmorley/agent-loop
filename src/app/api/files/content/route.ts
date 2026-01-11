import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { readFile, pathExists, getFileStats, getLanguageFromExtension } from "@/lib/files";
import path from "path";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");
    const filePath = searchParams.get("path");

    if (!projectId || !filePath) {
      return NextResponse.json(
        { error: "Project ID and file path are required" },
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

    // Security check: ensure file is within project directory
    const projectPath = project.containerPath;
    if (!projectPath) {
      return NextResponse.json(
        { error: "Project path not configured" },
        { status: 400 }
      );
    }

    const normalizedFilePath = path.normalize(filePath);
    const normalizedProjectPath = path.normalize(projectPath);

    if (!normalizedFilePath.startsWith(normalizedProjectPath)) {
      return NextResponse.json(
        { error: "Access denied: file outside project directory" },
        { status: 403 }
      );
    }

    // Check if file exists
    const exists = await pathExists(normalizedFilePath);
    if (!exists) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    // Get file stats
    const stats = await getFileStats(normalizedFilePath);
    if (stats.isDirectory) {
      return NextResponse.json(
        { error: "Cannot read directory as file" },
        { status: 400 }
      );
    }

    // Limit file size (5MB)
    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    if (stats.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File too large to display" },
        { status: 400 }
      );
    }

    // Read file content
    const content = await readFile(normalizedFilePath);
    const extension = path.extname(normalizedFilePath).slice(1);
    const language = getLanguageFromExtension(extension);

    return NextResponse.json({
      path: normalizedFilePath,
      name: path.basename(normalizedFilePath),
      content,
      language,
      size: stats.size,
      modified: stats.modified,
    });
  } catch (error) {
    console.error("File content error:", error);
    return NextResponse.json(
      { error: "Failed to read file" },
      { status: 500 }
    );
  }
}
