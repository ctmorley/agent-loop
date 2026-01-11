"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Terminal } from "@/components/terminal/terminal";
import { CodeChat } from "@/components/claude/code-chat";
import { LoopRunner } from "@/components/loop/loop-runner";
import { ProgressPanel } from "@/components/loop/progress-panel";
import {
  Play,
  CheckCircle,
  Circle,
  MessageSquare,
  Terminal as TerminalIcon,
  Workflow,
  History,
  SkipForward,
} from "lucide-react";

interface Story {
  id: string;
  title: string;
  description: string;
  status: string;
  acceptanceCriteria: string[];
  implementation?: string | null;
}

interface Project {
  id: string;
  name: string;
  containerPath: string | null;
}

interface Props {
  project: Project;
  stories: Story[];
  orgSlug: string;
}

export function RunPageClient({ project, stories, orgSlug }: Props) {
  const router = useRouter();
  const [currentStoryIndex, setCurrentStoryIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<"loop" | "chat" | "terminal" | "progress">("loop");
  const [contextFiles, setContextFiles] = useState<string[]>([]);

  const currentStory = stories[currentStoryIndex];

  const handleComplete = () => {
    if (currentStoryIndex < stories.length - 1) {
      setCurrentStoryIndex(currentStoryIndex + 1);
    }
    router.refresh();
  };

  const handleSkip = () => {
    if (currentStoryIndex < stories.length - 1) {
      setCurrentStoryIndex(currentStoryIndex + 1);
    }
    router.refresh();
  };

  if (!currentStory) {
    return (
      <div className="text-center py-16">
        <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-600" />
        <h3 className="text-lg font-semibold mb-2">All done!</h3>
        <p className="text-muted-foreground mb-4">
          All stories have been implemented.
        </p>
        <Button onClick={() => router.push(`/org/${orgSlug}/projects/${project.id}`)}>
          Back to Project
        </Button>
      </div>
    );
  }

  return (
    <div className="h-full">
      <ResizablePanelGroup orientation="horizontal">
        {/* Left panel: Story list */}
        <ResizablePanel defaultSize={18} minSize={15} maxSize={25}>
          <Card className="h-full overflow-hidden flex flex-col">
            <CardHeader className="py-3 flex-shrink-0">
              <CardTitle className="text-sm">Stories</CardTitle>
              <CardDescription className="text-xs">
                {currentStoryIndex + 1} of {stories.length}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-2 flex-1 overflow-y-auto">
              <div className="space-y-1">
                {stories.map((story, index) => (
                  <button
                    key={story.id}
                    onClick={() => setCurrentStoryIndex(index)}
                    className={`w-full flex items-center gap-2 p-2 rounded text-left text-sm transition-colors ${
                      index === currentStoryIndex
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted"
                    }`}
                  >
                    {story.status === "COMPLETED" ? (
                      <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0" />
                    ) : story.status === "SKIPPED" ? (
                      <SkipForward className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    ) : index === currentStoryIndex ? (
                      <Play className="h-4 w-4 flex-shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 flex-shrink-0" />
                    )}
                    <span className="truncate">{story.title}</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Center panel: Implementation Loop */}
        <ResizablePanel defaultSize={52}>
          <div className="h-full flex flex-col">
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as typeof activeTab)}
              className="flex-1 flex flex-col"
            >
              <TabsList className="w-full justify-start mb-4 flex-shrink-0">
                <TabsTrigger value="loop">
                  <Workflow className="h-4 w-4 mr-2" />
                  Implement
                </TabsTrigger>
                <TabsTrigger value="chat">
                  <MessageSquare className="h-4 w-4 mr-2" />
                  Chat
                </TabsTrigger>
                <TabsTrigger value="terminal">
                  <TerminalIcon className="h-4 w-4 mr-2" />
                  Terminal
                </TabsTrigger>
                <TabsTrigger value="progress">
                  <History className="h-4 w-4 mr-2" />
                  Progress
                </TabsTrigger>
              </TabsList>

              <TabsContent value="loop" className="flex-1 overflow-auto mt-0">
                <LoopRunner
                  projectId={project.id}
                  story={{
                    id: currentStory.id,
                    title: currentStory.title,
                    description: currentStory.description,
                    acceptanceCriteria: currentStory.acceptanceCriteria,
                  }}
                  contextFiles={contextFiles}
                  onComplete={handleComplete}
                  onSkip={handleSkip}
                />
              </TabsContent>

              <TabsContent value="chat" className="flex-1 mt-0">
                <div className="h-full border rounded-lg overflow-hidden">
                  <CodeChat projectId={project.id} contextFiles={contextFiles} />
                </div>
              </TabsContent>

              <TabsContent value="terminal" className="flex-1 mt-0">
                <div className="h-full">
                  <Terminal projectId={project.id} />
                </div>
              </TabsContent>

              <TabsContent value="progress" className="flex-1 mt-0">
                <ProgressPanel projectId={project.id} storyId={currentStory.id} />
              </TabsContent>
            </Tabs>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Right panel: Terminal (always visible) */}
        <ResizablePanel defaultSize={30} minSize={20}>
          <div className="h-full flex flex-col gap-4">
            <div className="flex-1 min-h-0">
              <Terminal projectId={project.id} />
            </div>
            <div className="h-[300px] flex-shrink-0">
              <ProgressPanel projectId={project.id} />
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
