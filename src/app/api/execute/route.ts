import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  execInContainer,
  execStreamInContainer,
  getOrCreateContainer,
  isDockerAvailable,
  CONTAINER_TEMPLATES,
} from "@/lib/docker";
import { z } from "zod";

const executeSchema = z.object({
  projectId: z.string(),
  command: z.string(),
  workDir: z.string().optional(),
  stream: z.boolean().optional().default(false),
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
    const validation = executeSchema.safeParse(body);

    if (!validation.success) {
      return new Response(
        JSON.stringify({
          error: validation.error.issues[0]?.message || "Invalid input",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const { projectId, command, workDir, stream } = validation.data;

    // Check Docker availability
    const dockerAvailable = await isDockerAvailable();
    if (!dockerAvailable) {
      return new Response(
        JSON.stringify({ error: "Docker is not available" }),
        { status: 503, headers: { "Content-Type": "application/json" } }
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

    // Get or create container
    const templateConfig = CONTAINER_TEMPLATES.nodejs; // Default to nodejs
    const containerId = await getOrCreateContainer({
      name: project.id,
      image: templateConfig.image!,
      workDir: templateConfig.workDir!,
      hostPath: project.containerPath || undefined,
      env: templateConfig.env,
    });

    // Parse command
    const cmdParts = parseCommand(command);
    const execWorkDir = workDir || templateConfig.workDir;

    if (stream) {
      // Streaming response
      const encoder = new TextEncoder();
      const readableStream = new ReadableStream({
        async start(controller) {
          try {
            const generator = execStreamInContainer(
              containerId,
              cmdParts,
              execWorkDir
            );

            for await (const chunk of generator) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`)
              );
            }
          } catch (error) {
            console.error("Exec stream error:", error);
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "stderr", data: "Execution error" })}\n\n`
              )
            );
          } finally {
            controller.close();
          }
        },
      });

      return new Response(readableStream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    } else {
      // Non-streaming response
      const result = await execInContainer(containerId, cmdParts, execWorkDir);

      return new Response(JSON.stringify(result), {
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    console.error("Execute error:", error);
    return new Response(JSON.stringify({ error: "Execution failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

/**
 * Parse a command string into an array
 * Handles quoted strings and escapes
 */
function parseCommand(command: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inQuote = false;
  let quoteChar = "";
  let escape = false;

  for (const char of command) {
    if (escape) {
      current += char;
      escape = false;
      continue;
    }

    if (char === "\\") {
      escape = true;
      continue;
    }

    if ((char === '"' || char === "'") && !inQuote) {
      inQuote = true;
      quoteChar = char;
      continue;
    }

    if (char === quoteChar && inQuote) {
      inQuote = false;
      quoteChar = "";
      continue;
    }

    if (char === " " && !inQuote) {
      if (current) {
        parts.push(current);
        current = "";
      }
      continue;
    }

    current += char;
  }

  if (current) {
    parts.push(current);
  }

  // If parsing failed, fall back to shell execution
  if (parts.length === 0) {
    return ["/bin/sh", "-c", command];
  }

  return parts;
}
