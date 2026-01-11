import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getGitHubToken, getGitHubUser } from "@/lib/github";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getGitHubToken(session.user.id);
    if (!token) {
      return NextResponse.json({
        connected: false,
        message: "GitHub not connected",
      });
    }

    try {
      const user = await getGitHubUser(token);
      return NextResponse.json({
        connected: true,
        user: {
          login: user.login,
          name: user.name,
          avatar_url: user.avatar_url,
        },
      });
    } catch (error) {
      // Token might be invalid/expired
      return NextResponse.json({
        connected: false,
        message: "GitHub token invalid or expired",
      });
    }
  } catch (error) {
    console.error("GitHub status error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
