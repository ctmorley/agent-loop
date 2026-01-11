import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { promises as fs } from "fs";
import path from "path";
import { z } from "zod";

const writeSchema = z.object({
  projectId: z.string(),
  changes: z.array(
    z.object({
      path: z.string(),
      action: z.enum(["create", "modify", "delete"]),
      content: z.string().optional(),
    })
  ),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validation = writeSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { projectId, changes } = validation.data;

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

    if (!project.containerPath) {
      return NextResponse.json(
        { error: "Project path not configured" },
        { status: 400 }
      );
    }

    const results: { path: string; success: boolean; error?: string }[] = [];
    const projectPath = path.normalize(project.containerPath);

    for (const change of changes) {
      try {
        // Construct full path and validate it's within project
        const fullPath = path.normalize(path.join(projectPath, change.path));

        if (!fullPath.startsWith(projectPath)) {
          results.push({
            path: change.path,
            success: false,
            error: "Path outside project directory",
          });
          continue;
        }

        switch (change.action) {
          case "create":
          case "modify":
            if (!change.content) {
              results.push({
                path: change.path,
                success: false,
                error: "Content is required for create/modify",
              });
              continue;
            }

            // Ensure directory exists
            const dir = path.dirname(fullPath);
            await fs.mkdir(dir, { recursive: true });

            // Write file
            await fs.writeFile(fullPath, change.content, "utf-8");
            results.push({ path: change.path, success: true });
            break;

          case "delete":
            try {
              await fs.unlink(fullPath);
              results.push({ path: change.path, success: true });
            } catch (err) {
              if ((err as NodeJS.ErrnoException).code === "ENOENT") {
                // File doesn't exist, consider it a success
                results.push({ path: change.path, success: true });
              } else {
                throw err;
              }
            }
            break;
        }
      } catch (err) {
        results.push({
          path: change.path,
          success: false,
          error: (err as Error).message,
        });
      }
    }

    // Log the file changes
    await db.progressEntry.create({
      data: {
        projectId,
        userId: session.user.id,
        type: "CHECKPOINT",
        content: JSON.stringify({
          action: "file_changes",
          changes: results,
          timestamp: new Date().toISOString(),
        }),
      },
    });

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    return NextResponse.json({
      success: failCount === 0,
      results,
      summary: `${successCount} succeeded, ${failCount} failed`,
    });
  } catch (error) {
    console.error("File write error:", error);
    return NextResponse.json(
      { error: "Failed to write files" },
      { status: 500 }
    );
  }
}
