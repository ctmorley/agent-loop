"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PlanViewer } from "./plan-viewer";
import { CodeDiff } from "./code-diff";
import { Loader2, Wand2, FileCode, Play } from "lucide-react";

interface Story {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  implementation?: string | null;
}

interface ImplementationPlan {
  summary: string;
  steps: {
    description: string;
    files: string[];
    type: "create" | "modify" | "delete";
  }[];
  estimatedComplexity: "low" | "medium" | "high";
  considerations?: string[];
}

interface CodeChange {
  path: string;
  action: "create" | "modify" | "delete" | string;
  content?: string;
  description?: string;
}

interface Props {
  story: Story;
  contextFiles: string[];
  onApplyChanges?: (changes: CodeChange[]) => void;
}

export function CodeGenerator({ story, contextFiles, onApplyChanges }: Props) {
  const [step, setStep] = useState<"idle" | "planning" | "generating" | "review">(
    story.implementation ? "review" : "idle"
  );
  const [plan, setPlan] = useState<ImplementationPlan | null>(
    story.implementation ? JSON.parse(story.implementation) : null
  );
  const [changes, setChanges] = useState<CodeChange[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleGeneratePlan = async () => {
    setLoading(true);
    setError("");
    setStep("planning");

    try {
      const response = await fetch("/api/claude/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyId: story.id,
          contextFiles,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to generate plan");
        setStep("idle");
        return;
      }

      setPlan(data.plan);
      setStep("review");
    } catch {
      setError("An error occurred while generating the plan");
      setStep("idle");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateCode = async () => {
    setLoading(true);
    setError("");
    setStep("generating");

    try {
      const response = await fetch("/api/claude/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyId: story.id,
          contextFiles,
          usePlan: true,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to generate code");
        setStep("review");
        return;
      }

      setChanges(data.changes);
      setStep("review");
    } catch {
      setError("An error occurred while generating code");
      setStep("review");
    } finally {
      setLoading(false);
    }
  };

  const handleApplyAll = () => {
    if (onApplyChanges) {
      onApplyChanges(changes);
    }
  };

  const handleApplyChange = (change: CodeChange) => {
    if (onApplyChanges) {
      onApplyChanges([change]);
    }
    // Remove from list
    setChanges(changes.filter((c) => c.path !== change.path));
  };

  const handleRejectChange = (change: CodeChange) => {
    setChanges(changes.filter((c) => c.path !== change.path));
  };

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Story Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{story.title}</CardTitle>
          <CardDescription>{story.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <p className="text-sm font-medium">Acceptance Criteria:</p>
            <ul className="space-y-1">
              {story.acceptanceCriteria.map((criterion, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <span className="text-primary">•</span>
                  {criterion}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Action Buttons */}
      {step === "idle" && (
        <div className="flex gap-3">
          <Button onClick={handleGeneratePlan} disabled={loading}>
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="mr-2 h-4 w-4" />
            )}
            Generate Implementation Plan
          </Button>
        </div>
      )}

      {/* Plan View */}
      {plan && step === "review" && (
        <div className="space-y-4">
          <PlanViewer plan={plan} />

          <div className="flex gap-3">
            <Button onClick={handleGenerateCode} disabled={loading}>
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileCode className="mr-2 h-4 w-4" />
              )}
              Generate Code
            </Button>
            <Button variant="outline" onClick={handleGeneratePlan} disabled={loading}>
              Regenerate Plan
            </Button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && step === "planning" && (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-muted-foreground">
                Analyzing codebase and creating implementation plan...
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {loading && step === "generating" && (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-muted-foreground">
                Generating code based on the implementation plan...
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Code Changes */}
      {changes.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Generated Code Changes</h3>
          <CodeDiff
            changes={changes}
            onApprove={handleApplyChange}
            onReject={handleRejectChange}
            onApproveAll={handleApplyAll}
          />
        </div>
      )}
    </div>
  );
}
