"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  MoreHorizontal,
  Trash2,
  Edit,
  GripVertical,
  Plus,
  CheckCircle,
  Circle,
  AlertCircle,
  Play,
} from "lucide-react";
import Link from "next/link";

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

export function StoryList({ stories, projectId, orgSlug }: Props) {
  const router = useRouter();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    if (!deleteId) return;

    setLoading(true);
    try {
      await fetch(`/api/stories/${deleteId}`, {
        method: "DELETE",
      });
      router.refresh();
    } finally {
      setLoading(false);
      setDeleteId(null);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "IN_PROGRESS":
        return <Play className="h-4 w-4 text-blue-600" />;
      case "FAILED":
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Circle className="h-4 w-4 text-gray-400" />;
    }
  };

  if (stories.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground mb-4">
          No stories yet. Use the wizard or import markdown to create stories.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3 max-h-[500px] overflow-y-auto">
        {stories.map((story, index) => (
          <div
            key={story.id}
            className="flex items-start gap-3 p-3 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <div className="flex items-center gap-2 text-muted-foreground">
              <GripVertical className="h-4 w-4 cursor-grab" />
              <span className="text-xs font-medium">{index + 1}</span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                {getStatusIcon(story.status)}
                <p className="font-medium truncate">{story.title}</p>
              </div>
              <p className="text-sm text-muted-foreground line-clamp-2">
                {story.description}
              </p>
              {story.acceptanceCriteria.length > 0 && (
                <p className="text-xs text-muted-foreground mt-1">
                  {story.acceptanceCriteria.length} acceptance criteria
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Badge
                variant={
                  story.status === "COMPLETED"
                    ? "default"
                    : story.status === "IN_PROGRESS"
                    ? "secondary"
                    : "outline"
                }
                className="text-xs"
              >
                {story.status}
              </Badge>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link
                      href={`/org/${orgSlug}/projects/${projectId}/stories?edit=${story.id}`}
                    >
                      <Edit className="mr-2 h-4 w-4" />
                      Edit
                    </Link>
                  </DropdownMenuItem>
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
          </div>
        ))}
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
