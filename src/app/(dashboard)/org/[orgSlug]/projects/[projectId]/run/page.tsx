import { Suspense } from "react";
import { requireProjectAccess } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowLeft, Play } from "lucide-react";
import { RunPageClient } from "./run-client";

interface Props {
  params: Promise<{ orgSlug: string; projectId: string }>;
}

export default async function RunPage({ params }: Props) {
  const { orgSlug, projectId } = await params;
  await requireProjectAccess(projectId);

  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      stories: {
        where: {
          status: { in: ["PENDING", "IN_PROGRESS"] },
        },
        orderBy: { priority: "asc" },
      },
    },
  });

  if (!project) {
    return <div>Project not found</div>;
  }

  if (project.stories.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link href={`/org/${orgSlug}/projects/${projectId}`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          </Link>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Run Loop</h2>
            <p className="text-muted-foreground">{project.name}</p>
          </div>
        </div>

        <div className="text-center py-16 border-2 border-dashed rounded-lg">
          <Play className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-semibold mb-2">No stories to implement</h3>
          <p className="text-muted-foreground mb-4 max-w-md mx-auto">
            All stories are either completed or there are no stories yet.
            Create stories in the PRD Builder to get started.
          </p>
          <Link href={`/org/${orgSlug}/projects/${projectId}/prd`}>
            <Button>Create Stories</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 h-[calc(100vh-10rem)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href={`/org/${orgSlug}/projects/${projectId}`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          </Link>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Run Loop</h2>
            <p className="text-muted-foreground">
              {project.name} &bull; {project.stories.length} stories to implement
            </p>
          </div>
        </div>
      </div>

      <Suspense fallback={<div>Loading...</div>}>
        <RunPageClient
          project={{
            id: project.id,
            name: project.name,
            containerPath: project.containerPath,
          }}
          stories={project.stories}
          orgSlug={orgSlug}
        />
      </Suspense>
    </div>
  );
}
