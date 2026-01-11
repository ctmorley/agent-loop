import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { searchFiles, searchInFiles, pathExists } from "@/lib/files";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");
    const query = searchParams.get("q");
    const type = searchParams.get("type") || "filename"; // "filename" or "content"

    if (!projectId || !query) {
      return NextResponse.json(
        { error: "Project ID and query are required" },
        { status: 400 }
      );
    }

    if (query.length < 2) {
      return NextResponse.json(
        { error: "Query must be at least 2 characters" },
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

    const projectPath = project.containerPath;
    if (!projectPath) {
      return NextResponse.json(
        { error: "Project path not configured" },
        { status: 400 }
      );
    }

    const exists = await pathExists(projectPath);
    if (!exists) {
      return NextResponse.json(
        { error: "Project directory not found" },
        { status: 404 }
      );
    }

    if (type === "content") {
      const results = await searchInFiles(projectPath, query, 50);
      return NextResponse.json({ type: "content", results });
    } else {
      const results = await searchFiles(projectPath, query, 50);
      return NextResponse.json({ type: "filename", results });
    }
  } catch (error) {
    console.error("File search error:", error);
    return NextResponse.json(
      { error: "Failed to search files" },
      { status: 500 }
    );
  }
}
