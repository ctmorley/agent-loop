import { requireProjectAccess } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { FilesExplorer } from "@/components/files/files-explorer";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, FolderOpen } from "lucide-react";

interface Props {
  params: Promise<{ orgSlug: string; projectId: string }>;
}

export default async function FilesPage({ params }: Props) {
  const { orgSlug, projectId } = await params;
  await requireProjectAccess(projectId);

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      containerPath: true,
    },
  });

  if (!project) {
    return <div>Project not found</div>;
  }

  if (!project.containerPath) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link href={`/org/${orgSlug}/projects/${projectId}`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Project
            </Button>
          </Link>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Files</h2>
            <p className="text-muted-foreground">{project.name}</p>
          </div>
        </div>

        <div className="text-center py-16 border-2 border-dashed rounded-lg">
          <FolderOpen className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-semibold mb-2">No project path configured</h3>
          <p className="text-muted-foreground mb-4 max-w-md mx-auto">
            This project doesn't have a local path or container configured.
            Update the project settings to add a path to your codebase.
          </p>
          <Link href={`/org/${orgSlug}/projects/${projectId}`}>
            <Button>Configure Project</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 h-[calc(100vh-12rem)]">
      <div className="flex items-center gap-4">
        <Link href={`/org/${orgSlug}/projects/${projectId}`}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </Link>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Files</h2>
          <p className="text-muted-foreground text-sm">
            {project.name} &bull; {project.containerPath}
          </p>
        </div>
      </div>

      <FilesExplorer projectId={projectId} />
    </div>
  );
}
