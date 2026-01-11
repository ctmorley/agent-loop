import { Suspense } from "react";
import { requireProjectAccess } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { StoryKanban } from "@/components/stories/story-kanban";
import { StoryEditDialog } from "@/components/stories/story-edit-dialog";
import Link from "next/link";
import { ArrowLeft, Plus, Play } from "lucide-react";

interface Props {
  params: Promise<{ orgSlug: string; projectId: string }>;
}

export default async function StoriesPage({ params }: Props) {
  const { orgSlug, projectId } = await params;
  await requireProjectAccess(projectId);

  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      stories: {
        orderBy: { priority: "asc" },
        include: {
          assignedTo: {
            select: { id: true, name: true, image: true },
          },
        },
      },
    },
  });

  if (!project) {
    return <div>Project not found</div>;
  }

  const pendingCount = project.stories.filter((s) => s.status === "PENDING").length;
  const inProgressCount = project.stories.filter((s) => s.status === "IN_PROGRESS").length;
  const completedCount = project.stories.filter((s) => s.status === "COMPLETED").length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href={`/org/${orgSlug}/projects/${projectId}/prd`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to PRD
            </Button>
          </Link>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Story Board</h2>
            <p className="text-muted-foreground">
              {project.name} &bull; {project.stories.length} stories
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{pendingCount}</span> pending
            {" "}&bull;{" "}
            <span className="font-medium text-blue-600">{inProgressCount}</span> in progress
            {" "}&bull;{" "}
            <span className="font-medium text-green-600">{completedCount}</span> done
          </div>
          <Link href={`/org/${orgSlug}/projects/${projectId}/prd`}>
            <Button variant="outline">
              <Plus className="mr-2 h-4 w-4" />
              Add Stories
            </Button>
          </Link>
          {pendingCount > 0 && (
            <Link href={`/org/${orgSlug}/projects/${projectId}/run`}>
              <Button>
                <Play className="mr-2 h-4 w-4" />
                Run Loop
              </Button>
            </Link>
          )}
        </div>
      </div>

      {project.stories.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed rounded-lg">
          <h3 className="text-lg font-semibold mb-2">No stories yet</h3>
          <p className="text-muted-foreground mb-4">
            Create user stories from the PRD Builder to get started.
          </p>
          <Link href={`/org/${orgSlug}/projects/${projectId}/prd`}>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Stories
            </Button>
          </Link>
        </div>
      ) : (
        <>
          <StoryKanban
            stories={project.stories}
            projectId={projectId}
            orgSlug={orgSlug}
          />
          <Suspense fallback={null}>
            <StoryEditDialog
              stories={project.stories}
              projectId={projectId}
              orgSlug={orgSlug}
            />
          </Suspense>
        </>
      )}
    </div>
  );
}
