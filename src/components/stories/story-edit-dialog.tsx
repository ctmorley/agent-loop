"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Plus, X, Loader2, Sparkles } from "lucide-react";

interface Story {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: number;
  acceptanceCriteria: string[];
}

interface Props {
  stories: Story[];
  projectId: string;
  orgSlug: string;
}

export function StoryEditDialog({ stories, projectId, orgSlug }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");

  const [loading, setLoading] = useState(false);
  const [refining, setRefining] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [criteria, setCriteria] = useState<string[]>([]);
  const [newCriterion, setNewCriterion] = useState("");
  const [refineFeedback, setRefineFeedback] = useState("");
  const [showRefine, setShowRefine] = useState(false);
  const [error, setError] = useState("");

  const story = editId ? stories.find((s) => s.id === editId) : null;

  useEffect(() => {
    if (story) {
      setTitle(story.title);
      setDescription(story.description);
      setStatus(story.status);
      setCriteria(story.acceptanceCriteria);
    }
  }, [story]);

  const handleClose = () => {
    setShowRefine(false);
    setRefineFeedback("");
    setError("");
    router.push(`/org/${orgSlug}/projects/${projectId}/stories`);
  };

  const handleRefine = async () => {
    if (!editId || !refineFeedback.trim()) return;
    setRefining(true);
    setError("");

    try {
      const response = await fetch(`/api/stories/${editId}/refine`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback: refineFeedback }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to refine story");
        return;
      }

      // Update local state with refined values
      setTitle(data.title);
      setDescription(data.description);
      setCriteria(data.acceptanceCriteria);
      setRefineFeedback("");
      setShowRefine(false);
      router.refresh();
    } catch {
      setError("An error occurred while refining the story");
    } finally {
      setRefining(false);
    }
  };

  const handleSave = async () => {
    if (!editId) return;
    setLoading(true);

    try {
      await fetch(`/api/stories/${editId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          status,
          acceptanceCriteria: criteria,
        }),
      });
      router.refresh();
      handleClose();
    } finally {
      setLoading(false);
    }
  };

  const addCriterion = () => {
    if (newCriterion.trim()) {
      setCriteria([...criteria, newCriterion.trim()]);
      setNewCriterion("");
    }
  };

  const removeCriterion = (index: number) => {
    setCriteria(criteria.filter((_, i) => i !== index));
  };

  return (
    <Dialog open={!!editId} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Story</DialogTitle>
          <DialogDescription>
            Update the story details and acceptance criteria.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Story title"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="As a [user], I want [feature] so that [benefit]"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
                <SelectItem value="FAILED">Failed</SelectItem>
                <SelectItem value="SKIPPED">Skipped</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Acceptance Criteria</Label>
            <div className="space-y-2">
              {criteria.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="flex-1 p-2 border rounded text-sm bg-gray-50 dark:bg-gray-800">
                    {c}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeCriterion(i)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newCriterion}
                onChange={(e) => setNewCriterion(e.target.value)}
                placeholder="Add criterion"
                onKeyDown={(e) => e.key === "Enter" && addCriterion()}
              />
              <Button variant="outline" onClick={addCriterion}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* AI Refinement Section */}
          <div className="border-t pt-4">
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {!showRefine ? (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setShowRefine(true)}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                Refine with AI
              </Button>
            ) : (
              <div className="space-y-3">
                <Label htmlFor="feedback">How should Claude improve this story?</Label>
                <Textarea
                  id="feedback"
                  value={refineFeedback}
                  onChange={(e) => setRefineFeedback(e.target.value)}
                  placeholder="e.g., Make it more specific, add error handling criteria, break into smaller stories..."
                  rows={2}
                />
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      setShowRefine(false);
                      setRefineFeedback("");
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={handleRefine}
                    disabled={refining || !refineFeedback.trim()}
                  >
                    {refining && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    <Sparkles className="mr-2 h-4 w-4" />
                    Refine
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
