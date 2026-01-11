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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  FileCode,
  Plus,
  X,
  Eye,
  Loader2,
  Info,
} from "lucide-react";

interface ContextFile {
  path: string;
  name: string;
  reason?: string;
  tokens?: number;
}

interface Story {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
}

interface Props {
  projectId: string;
  story?: Story | null;
  selectedFiles: ContextFile[];
  onAddFile: (file: ContextFile) => void;
  onRemoveFile: (path: string) => void;
  onViewFile: (path: string) => void;
  maxTokens?: number;
}

// Rough estimate: ~4 chars per token
function estimateTokens(content: string): number {
  return Math.ceil(content.length / 4);
}

export function ContextPanel({
  projectId,
  story,
  selectedFiles,
  onAddFile,
  onRemoveFile,
  onViewFile,
  maxTokens = 100000,
}: Props) {
  const [suggestedFiles, setSuggestedFiles] = useState<ContextFile[]>([]);
  const [loading, setLoading] = useState(false);

  // Calculate total tokens
  const totalTokens = selectedFiles.reduce((sum, f) => sum + (f.tokens || 0), 0);
  const tokenPercentage = Math.min(100, (totalTokens / maxTokens) * 100);

  // Auto-suggest files based on story content
  useEffect(() => {
    if (!story) {
      setSuggestedFiles([]);
      return;
    }

    const suggestFiles = async () => {
      setLoading(true);
      try {
        // Extract keywords from story
        const keywords = extractKeywords(story);

        if (keywords.length === 0) {
          setSuggestedFiles([]);
          return;
        }

        // Search for files matching keywords
        const results: ContextFile[] = [];

        for (const keyword of keywords.slice(0, 3)) {
          const response = await fetch(
            `/api/files/search?projectId=${projectId}&q=${encodeURIComponent(keyword)}&type=filename`
          );

          if (response.ok) {
            const data = await response.json();
            for (const result of data.results.slice(0, 3)) {
              if (
                result.type === "file" &&
                !results.some((r) => r.path === result.path) &&
                !selectedFiles.some((f) => f.path === result.path)
              ) {
                results.push({
                  path: result.path,
                  name: result.name,
                  reason: `Matches "${keyword}"`,
                });
              }
            }
          }
        }

        setSuggestedFiles(results.slice(0, 5));
      } catch {
        setSuggestedFiles([]);
      } finally {
        setLoading(false);
      }
    };

    suggestFiles();
  }, [story, projectId, selectedFiles]);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Info className="h-4 w-4" />
          Context Window
        </CardTitle>
        <CardDescription className="text-xs">
          Files Claude will see when implementing this story
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col gap-4 overflow-hidden">
        {/* Token usage */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Token usage</span>
            <span>
              {totalTokens.toLocaleString()} / {maxTokens.toLocaleString()}
            </span>
          </div>
          <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                tokenPercentage > 80
                  ? "bg-red-500"
                  : tokenPercentage > 60
                  ? "bg-yellow-500"
                  : "bg-green-500"
              }`}
              style={{ width: `${tokenPercentage}%` }}
            />
          </div>
        </div>

        {/* Selected files */}
        <div className="flex-1 overflow-hidden">
          <div className="text-xs font-medium mb-2">
            Included Files ({selectedFiles.length})
          </div>
          <ScrollArea className="h-[200px]">
            {selectedFiles.length === 0 ? (
              <div className="text-xs text-muted-foreground text-center py-4">
                No files selected. Add files from the file tree or use suggestions below.
              </div>
            ) : (
              <div className="space-y-1">
                {selectedFiles.map((file) => (
                  <div
                    key={file.path}
                    className="flex items-center gap-2 p-2 rounded bg-gray-50 dark:bg-gray-800 group"
                  >
                    <FileCode className="h-4 w-4 text-gray-500 flex-shrink-0" />
                    <span className="text-xs truncate flex-1">{file.name}</span>
                    {file.tokens && (
                      <Badge variant="secondary" className="text-[10px] h-5">
                        {file.tokens.toLocaleString()}
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100"
                      onClick={() => onViewFile(file.path)}
                    >
                      <Eye className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-600"
                      onClick={() => onRemoveFile(file.path)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>

        {/* Suggested files */}
        {story && (
          <div>
            <div className="text-xs font-medium mb-2 flex items-center gap-2">
              Suggested Files
              {loading && <Loader2 className="h-3 w-3 animate-spin" />}
            </div>
            {suggestedFiles.length === 0 && !loading ? (
              <div className="text-xs text-muted-foreground text-center py-2">
                No suggestions based on story content
              </div>
            ) : (
              <div className="space-y-1">
                {suggestedFiles.map((file) => (
                  <div
                    key={file.path}
                    className="flex items-center gap-2 p-2 rounded border border-dashed group hover:border-solid hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <FileCode className="h-4 w-4 text-gray-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs truncate">{file.name}</div>
                      {file.reason && (
                        <div className="text-[10px] text-muted-foreground truncate">
                          {file.reason}
                        </div>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => onAddFile(file)}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Extract keywords from story for file suggestions
function extractKeywords(story: Story): string[] {
  const text = `${story.title} ${story.description} ${story.acceptanceCriteria.join(" ")}`;

  // Common programming terms to look for
  const patterns = [
    /(?:create|add|implement|build|update|fix|refactor)\s+(\w+)/gi,
    /(\w+)(?:Component|Service|Controller|Model|View|Page|Hook|Context)/g,
    /(?:api|route|endpoint)\s*[:/]\s*(\w+)/gi,
    /(\w+)\.(?:ts|tsx|js|jsx|py|go|rs)/g,
  ];

  const keywords = new Set<string>();

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const keyword = match[1];
      if (keyword && keyword.length > 2 && keyword.length < 30) {
        keywords.add(keyword.toLowerCase());
      }
    }
  }

  // Also extract capitalized words (likely class/component names)
  const capitalizedWords = text.match(/[A-Z][a-z]+(?:[A-Z][a-z]+)*/g) || [];
  for (const word of capitalizedWords) {
    if (word.length > 3 && word.length < 30) {
      keywords.add(word.toLowerCase());
    }
  }

  return Array.from(keywords).slice(0, 5);
}
