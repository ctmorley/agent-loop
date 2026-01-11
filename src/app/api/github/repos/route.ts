import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getGitHubToken,
  listRepositories,
  getRepository,
  parseGitHubUrl,
  checkRepoAccess,
} from "@/lib/github";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getGitHubToken(session.user.id);
    if (!token) {
      return NextResponse.json(
        { error: "GitHub not connected. Please sign in with GitHub." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") as "all" | "owner" | "public" | "private" | "member" | null;
    const sort = searchParams.get("sort") as "created" | "updated" | "pushed" | "full_name" | null;
    const page = parseInt(searchParams.get("page") || "1");
    const perPage = parseInt(searchParams.get("per_page") || "30");

    // Check if we're looking up a specific repo
    const repoUrl = searchParams.get("url");
    if (repoUrl) {
      const parsed = parseGitHubUrl(repoUrl);
      if (!parsed) {
        return NextResponse.json(
          { error: "Invalid GitHub URL" },
          { status: 400 }
        );
      }

      const access = await checkRepoAccess(token, parsed.owner, parsed.repo);
      if (!access.hasAccess) {
        return NextResponse.json(
          { error: "Repository not found or no access" },
          { status: 404 }
        );
      }

      const repo = await getRepository(token, parsed.owner, parsed.repo);
      return NextResponse.json({ repo, access });
    }

    const repos = await listRepositories(token, {
      type: type || "all",
      sort: sort || "updated",
      per_page: perPage,
      page,
    });

    return NextResponse.json({ repos });
  } catch (error) {
    console.error("GitHub repos error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
