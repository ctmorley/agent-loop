import { requireProjectAccess } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MarkdownUploader } from "@/components/prd/markdown-uploader";
import { PrdWizard } from "@/components/prd/prd-wizard";
import { StoryList } from "@/components/prd/story-list";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

interface Props {
  params: Promise<{ orgSlug: string; projectId: string }>;
}

export default async function PrdBuilderPage({ params }: Props) {
  const { orgSlug, projectId } = await params;
  await requireProjectAccess(projectId);

  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      stories: {
        orderBy: { priority: "asc" },
      },
    },
  });

  if (!project) {
    return <div>Project not found</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">PRD Builder</h2>
          <p className="text-muted-foreground">
            Define requirements for {project.name}
          </p>
        </div>
        {project.stories.length > 0 && (
          <Link href={`/org/${orgSlug}/projects/${projectId}/stories`}>
            <Button>
              View Story Board
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Input Methods */}
        <Card>
          <CardHeader>
            <CardTitle>Create Stories</CardTitle>
            <CardDescription>
              Import from markdown or use the AI wizard
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="wizard">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="wizard">AI Wizard</TabsTrigger>
                <TabsTrigger value="markdown">Import Markdown</TabsTrigger>
              </TabsList>
              <TabsContent value="wizard" className="mt-4">
                <PrdWizard projectId={projectId} orgSlug={orgSlug} />
              </TabsContent>
              <TabsContent value="markdown" className="mt-4">
                <MarkdownUploader projectId={projectId} orgSlug={orgSlug} />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Stories Preview */}
        <Card>
          <CardHeader>
            <CardTitle>Stories ({project.stories.length})</CardTitle>
            <CardDescription>
              Generated user stories from your requirements
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StoryList
              stories={project.stories}
              projectId={projectId}
              orgSlug={orgSlug}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
