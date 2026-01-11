import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { chatAboutCode, FileContext, fitContextToBudget } from "@/lib/claude";
import { readFile, getLanguageFromExtension } from "@/lib/files";
import { canMakeApiCall, trackApiUsage } from "@/lib/usage";
import { z } from "zod";
import path from "path";

const chatSchema = z.object({
  projectId: z.string(),
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string(),
    })
  ),
  contextFiles: z.array(z.string()).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const body = await request.json();
    const validation = chatSchema.safeParse(body);

    if (!validation.success) {
      return new Response(
        JSON.stringify({
          error: validation.error.issues[0]?.message || "Invalid input",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const { projectId, messages, contextFiles } = validation.data;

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
      return new Response(JSON.stringify({ error: "Project not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Check access
    const user = await db.user.findUnique({
      where: { id: session.user.id },
    });

    const isAppAdmin = user?.role === "APP_ADMIN";
    const isOrgMember = project.organization.memberships.length > 0;

    if (!isAppAdmin && !isOrgMember) {
      return new Response(JSON.stringify({ error: "Access denied" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Check usage limits before API call
    const usageCheck = await canMakeApiCall(
      project.organizationId,
      4000 // Estimated tokens for chat
    );
    if (!usageCheck.allowed) {
      return new Response(
        JSON.stringify({ error: usageCheck.reason || "Usage limit exceeded" }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }

    // Load context files
    const context: FileContext[] = [];

    if (contextFiles && contextFiles.length > 0 && project.containerPath) {
      for (const filePath of contextFiles) {
        try {
          const normalizedPath = path.normalize(filePath);
          const projectPath = path.normalize(project.containerPath);

          if (!normalizedPath.startsWith(projectPath)) {
            continue;
          }

          const content = await readFile(normalizedPath);
          const ext = path.extname(normalizedPath).slice(1);

          context.push({
            path: normalizedPath.replace(projectPath, "").replace(/^\//, ""),
            content,
            language: getLanguageFromExtension(ext),
          });
        } catch {
          // Skip files that can't be read
        }
      }
    }

    // Fit context to budget
    const fittedContext = fitContextToBudget(context);

    // Store organization ID for usage tracking in stream
    const organizationId = project.organizationId;

    // Create streaming response
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const generator = chatAboutCode(messages, fittedContext);

          for await (const chunk of generator) {
            if (chunk.type === "text") {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ text: chunk.content })}\n\n`)
              );
            } else if (chunk.type === "done") {
              // Track usage at end of stream
              if (chunk.usage) {
                await trackApiUsage(
                  {
                    organizationId,
                    projectId,
                  },
                  chunk.usage.inputTokens,
                  chunk.usage.outputTokens,
                  chunk.usage.model
                );
              }
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ done: true, usage: chunk.usage })}\n\n`)
              );
            }
          }
        } catch (error) {
          console.error("Chat stream error:", error);
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ error: "Stream error" })}\n\n`
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    console.error("Chat error:", error);
    return new Response(JSON.stringify({ error: "Failed to process chat" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
