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
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  MoreVertical,
  Play,
  CheckCircle,
  XCircle,
  SkipForward,
  Trash2,
  Edit,
  ChevronRight,
} from "lucide-react";

interface Story {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: number;
  acceptanceCriteria: string[];
  assignedTo?: {
    id: string;
    name: string | null;
    image: string | null;
  } | null;
}

interface Props {
  stories: Story[];
  projectId: string;
  orgSlug: string;
}

const COLUMNS = [
  { id: "PENDING", title: "To Do", color: "bg-gray-100 dark:bg-gray-800" },
  { id: "IN_PROGRESS", title: "In Progress", color: "bg-blue-50 dark:bg-blue-900/20" },
  { id: "COMPLETED", title: "Done", color: "bg-green-50 dark:bg-green-900/20" },
  { id: "FAILED", title: "Failed", color: "bg-red-50 dark:bg-red-900/20" },
  { id: "SKIPPED", title: "Skipped", color: "bg-yellow-50 dark:bg-yellow-900/20" },
];

export function StoryKanban({ stories, projectId, orgSlug }: Props) {
  const router = useRouter();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const updateStatus = async (storyId: string, newStatus: string) => {
    setUpdatingId(storyId);
    try {
      await fetch(`/api/stories/${storyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      router.refresh();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setLoading(true);
    try {
      await fetch(`/api/stories/${deleteId}`, { method: "DELETE" });
      router.refresh();
    } finally {
      setLoading(false);
      setDeleteId(null);
    }
  };

  const getStoriesByStatus = (status: string) =>
    stories
      .filter((s) => s.status === status)
      .sort((a, b) => a.priority - b.priority);

  return (
    <>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {COLUMNS.map((column) => {
          const columnStories = getStoriesByStatus(column.id);
          return (
            <div
              key={column.id}
              className={`flex-shrink-0 w-72 rounded-lg ${column.color}`}
            >
              <div className="p-3 border-b">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-sm">{column.title}</h3>
                  <Badge variant="secondary" className="text-xs">
                    {columnStories.length}
                  </Badge>
                </div>
              </div>
              <div className="p-2 space-y-2 min-h-[200px]">
                {columnStories.map((story) => (
                  <Card
                    key={story.id}
                    className={`shadow-sm ${
                      updatingId === story.id ? "opacity-50" : ""
                    }`}
                  >
                    <CardHeader className="p-3 pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-sm font-medium line-clamp-2">
                          {story.title}
                        </CardTitle>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 w-6 p-0"
                            >
                              <MoreVertical className="h-3 w-3" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() =>
                                router.push(
                                  `/org/${orgSlug}/projects/${projectId}/stories?edit=${story.id}`
                                )
                              }
                            >
                              <Edit className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {column.id !== "IN_PROGRESS" && (
                              <DropdownMenuItem
                                onClick={() =>
                                  updateStatus(story.id, "IN_PROGRESS")
                                }
                              >
                                <Play className="mr-2 h-4 w-4" />
                                Start
                              </DropdownMenuItem>
                            )}
                            {column.id !== "COMPLETED" && (
                              <DropdownMenuItem
                                onClick={() =>
                                  updateStatus(story.id, "COMPLETED")
                                }
                              >
                                <CheckCircle className="mr-2 h-4 w-4" />
                                Complete
                              </DropdownMenuItem>
                            )}
                            {column.id !== "FAILED" && (
                              <DropdownMenuItem
                                onClick={() => updateStatus(story.id, "FAILED")}
                              >
                                <XCircle className="mr-2 h-4 w-4" />
                                Mark Failed
                              </DropdownMenuItem>
                            )}
                            {column.id !== "SKIPPED" && (
                              <DropdownMenuItem
                                onClick={() =>
                                  updateStatus(story.id, "SKIPPED")
                                }
                              >
                                <SkipForward className="mr-2 h-4 w-4" />
                                Skip
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-red-600"
                              onClick={() => setDeleteId(story.id)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      {story.description && (
                        <CardDescription className="text-xs line-clamp-2 mt-1">
                          {story.description}
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                      {story.acceptanceCriteria.length > 0 && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <ChevronRight className="h-3 w-3" />
                          {story.acceptanceCriteria.length} criteria
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Story</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this story? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={loading}
              className="bg-red-600 hover:bg-red-700"
            >
              {loading ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
