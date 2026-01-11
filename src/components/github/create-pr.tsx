"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { GitPullRequest, Loader2, ExternalLink } from "lucide-react";

interface Story {
  id: string;
  title: string;
  description: string;
}

interface Props {
  projectId: string;
  stories?: Story[];
  currentBranch: string;
  baseBranch?: string;
  onCreated?: (pr: { number: number; url: string }) => void;
}

export function CreatePR({
  projectId,
  stories = [],
  currentBranch,
  baseBranch = "main",
  onCreated,
}: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [createdPR, setCreatedPR] = useState<{ number: number; url: string } | null>(null);

  const [title, setTitle] = useState(
    stories.length === 1
      ? `Implement: ${stories[0].title}`
      : stories.length > 1
      ? `Implement ${stories.length} stories`
      : ""
  );

  const [body, setBody] = useState(() => {
    if (stories.length === 0) return "";

    let prBody = "## Summary\n\n";

    if (stories.length === 1) {
      prBody += `${stories[0].description}\n\n`;
    } else {
      prBody += "This PR implements the following stories:\n\n";
      stories.forEach((story) => {
        prBody += `- **${story.title}**: ${story.description}\n`;
      });
      prBody += "\n";
    }

    prBody += "## Changes\n\n";
    prBody += "<!-- Describe the main changes here -->\n\n";
    prBody += "## Test Plan\n\n";
    prBody += "- [ ] Manual testing\n";
    prBody += "- [ ] Automated tests pass\n\n";
    prBody += "---\n";
    prBody += "Generated with [Agent Loop](https://agentloop.dev)";

    return prBody;
  });

  const [isDraft, setIsDraft] = useState(false);

  const handleCreate = async () => {
    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    setLoading(true);
    setError("");

    try {
      // First push the current branch
      const pushResponse = await fetch("/api/github/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          branch: currentBranch,
        }),
      });

      if (!pushResponse.ok) {
        const pushData = await pushResponse.json();
        throw new Error(pushData.error || "Failed to push branch");
      }

      // Create the PR
      const response = await fetch("/api/github/pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          title,
          body,
          head: currentBranch,
          base: baseBranch,
          draft: isDraft,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setCreatedPR({ number: data.pr.number, url: data.pr.url });
      onCreated?.(data.pr);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      setCreatedPR(null);
      setError("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <GitPullRequest className="h-4 w-4 mr-2" />
          Create Pull Request
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create Pull Request</DialogTitle>
          <DialogDescription>
            Push changes and create a pull request on GitHub
          </DialogDescription>
        </DialogHeader>

        {createdPR ? (
          <div className="py-6 text-center">
            <GitPullRequest className="h-12 w-12 mx-auto mb-4 text-green-600" />
            <h3 className="text-lg font-semibold mb-2">Pull Request Created!</h3>
            <p className="text-muted-foreground mb-4">
              PR #{createdPR.number} has been created successfully.
            </p>
            <Button asChild>
              <a href={createdPR.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4 mr-2" />
                View on GitHub
              </a>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Branch info */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted p-3 rounded-lg">
              <span className="font-medium">{currentBranch}</span>
              <span>→</span>
              <span className="font-medium">{baseBranch}</span>
            </div>

            {/* Error */}
            {error && (
              <div className="text-sm text-red-600 bg-red-50 dark:bg-red-950 p-3 rounded-lg">
                {error}
              </div>
            )}

            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="pr-title">Title</Label>
              <Input
                id="pr-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Pull request title"
                disabled={loading}
              />
            </div>

            {/* Body */}
            <div className="space-y-2">
              <Label htmlFor="pr-body">Description</Label>
              <Textarea
                id="pr-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Describe your changes..."
                rows={10}
                disabled={loading}
              />
            </div>

            {/* Draft checkbox */}
            <div className="flex items-center space-x-2">
              <Checkbox
                id="draft"
                checked={isDraft}
                onCheckedChange={(checked) => setIsDraft(checked as boolean)}
                disabled={loading}
              />
              <label
                htmlFor="draft"
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
              >
                Create as draft
              </label>
            </div>
          </div>
        )}

        {!createdPR && (
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={loading || !title.trim()}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <GitPullRequest className="h-4 w-4 mr-2" />
                  Create PR
                </>
              )}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
