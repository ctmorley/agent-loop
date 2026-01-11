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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Lightbulb,
  GitBranch,
  AlertCircle,
  Flag,
  Plus,
  RefreshCw,
  Loader2,
} from "lucide-react";

interface ProgressEntry {
  id: string;
  type: "LEARNING" | "DECISION" | "ERROR" | "CHECKPOINT";
  content: string;
  createdAt: string;
  user?: {
    name: string;
  };
  story?: {
    title: string;
  };
}

interface Props {
  projectId: string;
  storyId?: string;
}

export function ProgressPanel({ projectId, storyId }: Props) {
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEntry, setNewEntry] = useState({ type: "LEARNING", content: "" });
  const [submitting, setSubmitting] = useState(false);

  const fetchEntries = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ projectId });
      if (storyId) {
        params.set("storyId", storyId);
      }

      const response = await fetch(`/api/progress?${params}`);
      const data = await response.json();

      if (response.ok) {
        setEntries(data.entries);
      }
    } catch (error) {
      console.error("Failed to fetch progress:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEntries();
  }, [projectId, storyId]);

  const addEntry = async () => {
    if (!newEntry.content.trim()) return;

    setSubmitting(true);
    try {
      const response = await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          storyId,
          type: newEntry.type,
          content: newEntry.content,
        }),
      });

      if (response.ok) {
        setNewEntry({ type: "LEARNING", content: "" });
        setShowAddForm(false);
        fetchEntries();
      }
    } catch (error) {
      console.error("Failed to add entry:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "LEARNING":
        return <Lightbulb className="h-4 w-4 text-yellow-500" />;
      case "DECISION":
        return <GitBranch className="h-4 w-4 text-blue-500" />;
      case "ERROR":
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case "CHECKPOINT":
        return <Flag className="h-4 w-4 text-green-500" />;
      default:
        return <Flag className="h-4 w-4" />;
    }
  };

  const getTypeBadgeVariant = (type: string) => {
    switch (type) {
      case "LEARNING":
        return "secondary";
      case "DECISION":
        return "default";
      case "ERROR":
        return "destructive";
      case "CHECKPOINT":
        return "outline";
      default:
        return "secondary";
    }
  };

  const parseContent = (content: string) => {
    try {
      const parsed = JSON.parse(content);
      return parsed.message || content;
    } catch {
      return content;
    }
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="py-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm">Progress & Learnings</CardTitle>
            <CardDescription className="text-xs">
              Track decisions and insights
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={fetchEntries}>
              <RefreshCw className="h-3 w-3" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAddForm(!showAddForm)}
            >
              <Plus className="h-3 w-3 mr-1" />
              Add
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto">
        {showAddForm && (
          <div className="mb-4 p-3 border rounded-lg space-y-3">
            <Select
              value={newEntry.type}
              onValueChange={(v) => setNewEntry({ ...newEntry, type: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="LEARNING">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-yellow-500" />
                    Learning
                  </div>
                </SelectItem>
                <SelectItem value="DECISION">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-blue-500" />
                    Decision
                  </div>
                </SelectItem>
                <SelectItem value="ERROR">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-red-500" />
                    Error
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
            <Textarea
              placeholder="What did you learn or decide?"
              value={newEntry.content}
              onChange={(e) =>
                setNewEntry({ ...newEntry, content: e.target.value })
              }
              rows={3}
            />
            <div className="flex gap-2 justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAddForm(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={addEntry}
                disabled={submitting || !newEntry.content.trim()}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Save"
                )}
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : entries.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-sm">
            No progress entries yet.
            <br />
            Add learnings and decisions as you work.
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="p-3 border rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-start gap-2">
                  {getTypeIcon(entry.type)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant={getTypeBadgeVariant(entry.type) as "secondary" | "default" | "destructive" | "outline"}>
                        {entry.type.toLowerCase()}
                      </Badge>
                      {entry.story && (
                        <span className="text-xs text-muted-foreground truncate">
                          {entry.story.title}
                        </span>
                      )}
                    </div>
                    <p className="text-sm">{parseContent(entry.content)}</p>
                    <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                      {entry.user?.name && <span>{entry.user.name}</span>}
                      <span>
                        {new Date(entry.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
