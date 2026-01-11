"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Play,
  Pause,
  SkipForward,
  CheckCircle,
  XCircle,
  Clock,
  Loader2,
  GitCommit,
  Code,
  FileCheck,
  AlertTriangle,
} from "lucide-react";
import { CodeDiff } from "@/components/claude/code-diff";
import { PlanViewer } from "@/components/claude/plan-viewer";
import { QualityResults } from "./quality-results";

interface Story {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
}

interface LoopState {
  storyId: string;
  phase: string;
  plan?: string;
  generatedCode?: {
    explanation: string;
    changes: Array<{
      path: string;
      action: string;
      content?: string;
    }>;
  };
  qualityResults?: Array<{
    name: string;
    passed: boolean;
    output: string;
    errors: string[];
    duration: number;
  }>;
  error?: string;
  pendingIntervention?: string;
  commitSha?: string;
}

interface Props {
  projectId: string;
  story: Story;
  contextFiles: string[];
  onComplete: () => void;
  onSkip: () => void;
}

export function LoopRunner({
  projectId,
  story,
  contextFiles,
  onComplete,
  onSkip,
}: Props) {
  const [state, setState] = useState<LoopState | null>(null);
  const [loading, setLoading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [commitMessage, setCommitMessage] = useState(`Implement: ${story.title}`);
  const [showSkipDialog, setShowSkipDialog] = useState(false);

  const runAction = async (action: string, data?: Record<string, unknown>) => {
    setLoading(true);
    try {
      const response = await fetch("/api/loop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          storyId: story.id,
          action,
          data: { ...data, contextPaths: contextFiles },
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error);
      }

      if (result.state) {
        setState(result.state);

        if (result.state.phase === "completed") {
          onComplete();
        }
      }
    } catch (error) {
      console.error("Loop action error:", error);
      setState((prev) =>
        prev
          ? { ...prev, phase: "failed", error: (error as Error).message }
          : null
      );
    } finally {
      setLoading(false);
    }
  };

  const startLoop = () => runAction("start");
  const approvePlan = () => runAction("approve_plan");
  const approveCode = () => runAction("approve_code");
  const approveCommit = () => runAction("approve_commit", { message: commitMessage });
  const skipStory = async () => {
    await runAction("skip");
    onSkip();
  };

  const togglePause = async () => {
    await runAction(paused ? "resume" : "pause");
    setPaused(!paused);
  };

  const getPhaseIcon = (phase: string) => {
    switch (phase) {
      case "planning":
        return <Clock className="h-4 w-4" />;
      case "generating":
        return <Code className="h-4 w-4" />;
      case "reviewing":
        return <FileCheck className="h-4 w-4" />;
      case "quality_check":
        return <AlertTriangle className="h-4 w-4" />;
      case "committing":
        return <GitCommit className="h-4 w-4" />;
      case "completed":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "failed":
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Clock className="h-4 w-4" />;
    }
  };

  const getPhaseLabel = (phase: string) => {
    switch (phase) {
      case "planning":
        return "Planning Implementation";
      case "generating":
        return "Generating Code";
      case "reviewing":
        return "Awaiting Review";
      case "quality_check":
        return "Running Quality Checks";
      case "committing":
        return "Ready to Commit";
      case "completed":
        return "Completed";
      case "failed":
        return "Failed";
      case "paused":
        return "Paused";
      default:
        return "Idle";
    }
  };

  // Not started state
  if (!state) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Play className="h-5 w-5" />
            Ready to Implement
          </CardTitle>
          <CardDescription>
            Click start to begin the implementation loop for this story.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg">
              <h4 className="font-medium mb-2">{story.title}</h4>
              <p className="text-sm text-muted-foreground mb-3">
                {story.description}
              </p>
              {story.acceptanceCriteria.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-1">Acceptance Criteria:</p>
                  <ul className="list-disc list-inside text-sm text-muted-foreground">
                    {story.acceptanceCriteria.map((ac, i) => (
                      <li key={i}>{ac}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <Button onClick={startLoop} disabled={loading}>
                {loading ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 mr-2" />
                )}
                Start Implementation
              </Button>
              <Button variant="outline" onClick={() => setShowSkipDialog(true)}>
                <SkipForward className="h-4 w-4 mr-2" />
                Skip Story
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Status Header */}
      <Card>
        <CardHeader className="py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                getPhaseIcon(state.phase)
              )}
              <div>
                <CardTitle className="text-base">{getPhaseLabel(state.phase)}</CardTitle>
                <CardDescription className="text-xs">{story.title}</CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  state.phase === "completed"
                    ? "default"
                    : state.phase === "failed"
                    ? "destructive"
                    : "secondary"
                }
              >
                {state.phase}
              </Badge>
              {state.phase !== "completed" && state.phase !== "failed" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={togglePause}
                    disabled={loading}
                  >
                    {paused ? (
                      <>
                        <Play className="h-4 w-4 mr-1" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-4 w-4 mr-1" />
                        Pause
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSkipDialog(true)}
                    disabled={loading}
                  >
                    <SkipForward className="h-4 w-4 mr-1" />
                    Skip
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Error State */}
      {state.phase === "failed" && state.error && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center gap-2">
              <XCircle className="h-5 w-5" />
              Implementation Failed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">{state.error}</p>
            <div className="flex gap-2">
              <Button onClick={startLoop}>
                <Play className="h-4 w-4 mr-2" />
                Retry
              </Button>
              <Button variant="outline" onClick={() => setShowSkipDialog(true)}>
                Skip Story
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Plan Review */}
      {state.pendingIntervention === "approve_plan" && state.plan && (
        <Card>
          <CardHeader>
            <CardTitle>Review Implementation Plan</CardTitle>
            <CardDescription>
              Review the proposed implementation plan before code generation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PlanViewer plan={state.plan} />
            <div className="flex gap-2 mt-4">
              <Button onClick={approvePlan} disabled={loading}>
                {loading ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <CheckCircle className="h-4 w-4 mr-2" />
                )}
                Approve & Generate Code
              </Button>
              <Button variant="outline" onClick={() => setShowSkipDialog(true)}>
                Skip Story
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Code Review */}
      {state.pendingIntervention === "approve_code" && state.generatedCode && (
        <Card>
          <CardHeader>
            <CardTitle>Review Generated Code</CardTitle>
            <CardDescription>
              Review the generated code changes before applying them.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm">{state.generatedCode.explanation}</p>
              </div>

              <CodeDiff changes={state.generatedCode.changes} />

              <div className="flex gap-2">
                <Button onClick={approveCode} disabled={loading}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <CheckCircle className="h-4 w-4 mr-2" />
                  )}
                  Apply Changes & Run Tests
                </Button>
                <Button variant="outline" onClick={() => setShowSkipDialog(true)}>
                  Skip Story
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quality Check Results */}
      {state.pendingIntervention === "fix_quality" && state.qualityResults && (
        <Card className="border-yellow-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-600">
              <AlertTriangle className="h-5 w-5" />
              Quality Checks Failed
            </CardTitle>
            <CardDescription>
              Some quality checks did not pass. Review and fix the issues.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <QualityResults results={state.qualityResults} />
            <div className="flex gap-2 mt-4">
              <Button onClick={approveCode} disabled={loading}>
                Retry Quality Checks
              </Button>
              <Button
                variant="outline"
                onClick={() => runAction("continue_to_commit")}
              >
                Skip & Continue to Commit
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Commit Approval */}
      {state.pendingIntervention === "approve_commit" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitCommit className="h-5 w-5" />
              Ready to Commit
            </CardTitle>
            <CardDescription>
              All checks passed. Review and commit the changes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {state.qualityResults && (
                <QualityResults results={state.qualityResults} />
              )}

              <div>
                <label className="text-sm font-medium mb-2 block">
                  Commit Message
                </label>
                <Textarea
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  rows={3}
                />
              </div>

              <div className="flex gap-2">
                <Button onClick={approveCommit} disabled={loading || !commitMessage.trim()}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <GitCommit className="h-4 w-4 mr-2" />
                  )}
                  Commit Changes
                </Button>
                <Button variant="outline" onClick={() => setShowSkipDialog(true)}>
                  Skip Story
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Completed State */}
      {state.phase === "completed" && (
        <Card className="border-green-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-green-600">
              <CheckCircle className="h-5 w-5" />
              Story Completed
            </CardTitle>
            <CardDescription>
              The story has been successfully implemented and committed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {state.commitSha && (
              <p className="text-sm text-muted-foreground mb-4">
                Commit: <code className="bg-muted px-1 rounded">{state.commitSha}</code>
              </p>
            )}
            <Button onClick={onComplete}>
              Continue to Next Story
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Skip Confirmation Dialog */}
      <AlertDialog open={showSkipDialog} onOpenChange={setShowSkipDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Skip this story?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark the story as skipped and move to the next one.
              You can come back to it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={skipStory}>Skip Story</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
