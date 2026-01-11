import { requireProjectAccess } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";
import {
  FileText,
  Kanban,
  Play,
  Settings,
  CheckCircle,
  Circle,
  AlertCircle,
  FolderOpen,
} from "lucide-react";

interface Props {
  params: Promise<{ orgSlug: string; projectId: string }>;
}

export default async function ProjectPage({ params }: Props) {
  const { orgSlug, projectId } = await params;
  await requireProjectAccess(projectId);

  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      organization: true,
      stories: {
        orderBy: { priority: "asc" },
      },
      _count: {
        select: {
          stories: true,
          progressEntries: true,
        },
      },
    },
  });

  if (!project) {
    return <div>Project not found</div>;
  }

  const storyStats = {
    total: project.stories.length,
    pending: project.stories.filter((s) => s.status === "PENDING").length,
    inProgress: project.stories.filter((s) => s.status === "IN_PROGRESS").length,
    completed: project.stories.filter((s) => s.status === "COMPLETED").length,
    failed: project.stories.filter((s) => s.status === "FAILED").length,
  };

  const completionPercentage =
    storyStats.total > 0
      ? Math.round((storyStats.completed / storyStats.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight">{project.name}</h2>
            <Badge variant={project.status === "ACTIVE" ? "default" : "secondary"}>
              {project.status}
            </Badge>
          </div>
          {project.description && (
            <p className="text-muted-foreground mt-1">{project.description}</p>
          )}
        </div>
        <div className="flex gap-2">
          <Link href={`/org/${orgSlug}/projects/${projectId}/files`}>
            <Button variant="outline">
              <FolderOpen className="mr-2 h-4 w-4" />
              Files
            </Button>
          </Link>
          <Link href={`/org/${orgSlug}/projects/${projectId}/prd`}>
            <Button variant="outline">
              <FileText className="mr-2 h-4 w-4" />
              PRD Builder
            </Button>
          </Link>
          <Link href={`/org/${orgSlug}/projects/${projectId}/stories`}>
            <Button>
              <Kanban className="mr-2 h-4 w-4" />
              Story Board
            </Button>
          </Link>
        </div>
      </div>

      {/* Progress Overview */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Stories</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{storyStats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">In Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {storyStats.inProgress}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Completed</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {storyStats.completed}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completionPercentage}%</div>
            <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
              <div
                className="bg-green-600 h-2 rounded-full"
                style={{ width: `${completionPercentage}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Stories Preview */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Stories</CardTitle>
              <CardDescription>
                User stories for this project
              </CardDescription>
            </div>
            <Link href={`/org/${orgSlug}/projects/${projectId}/stories`}>
              <Button variant="outline" size="sm">
                View All
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {project.stories.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-4">
                No stories yet. Create your PRD to generate stories.
              </p>
              <Link href={`/org/${orgSlug}/projects/${projectId}/prd`}>
                <Button>
                  <FileText className="mr-2 h-4 w-4" />
                  Open PRD Builder
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {project.stories.slice(0, 5).map((story) => (
                <div
                  key={story.id}
                  className="flex items-center justify-between p-3 border rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    {story.status === "COMPLETED" ? (
                      <CheckCircle className="h-5 w-5 text-green-600" />
                    ) : story.status === "IN_PROGRESS" ? (
                      <Play className="h-5 w-5 text-blue-600" />
                    ) : story.status === "FAILED" ? (
                      <AlertCircle className="h-5 w-5 text-red-600" />
                    ) : (
                      <Circle className="h-5 w-5 text-gray-400" />
                    )}
                    <div>
                      <p className="font-medium">{story.title}</p>
                      <p className="text-sm text-muted-foreground line-clamp-1">
                        {story.description}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={
                      story.status === "COMPLETED"
                        ? "default"
                        : story.status === "IN_PROGRESS"
                        ? "secondary"
                        : "outline"
                    }
                  >
                    {story.status}
                  </Badge>
                </div>
              ))}
              {project.stories.length > 5 && (
                <p className="text-sm text-muted-foreground text-center">
                  +{project.stories.length - 5} more stories
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
