"use client";

import { useState, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Search,
  File,
  Folder,
  FileCode,
  Loader2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface FileResult {
  path: string;
  name: string;
  type: "file" | "directory";
}

interface ContentResult {
  path: string;
  line: number;
  content: string;
  match: string;
}

interface Props {
  projectId: string;
  onSelectFile: (path: string) => void;
  onClose?: () => void;
}

export function FileSearch({ projectId, onSelectFile, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [searchType, setSearchType] = useState<"filename" | "content">("filename");
  const [loading, setLoading] = useState(false);
  const [fileResults, setFileResults] = useState<FileResult[]>([]);
  const [contentResults, setContentResults] = useState<ContentResult[]>([]);
  const [error, setError] = useState("");

  const handleSearch = useCallback(async () => {
    if (query.length < 2) {
      setError("Enter at least 2 characters");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/files/search?projectId=${projectId}&q=${encodeURIComponent(query)}&type=${searchType}`
      );
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Search failed");
        return;
      }

      if (data.type === "filename") {
        setFileResults(data.results);
        setContentResults([]);
      } else {
        setContentResults(data.results);
        setFileResults([]);
      }
    } catch {
      setError("Search failed");
    } finally {
      setLoading(false);
    }
  }, [projectId, query, searchType]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  const clearSearch = () => {
    setQuery("");
    setFileResults([]);
    setContentResults([]);
    setError("");
  };

  return (
    <div className="h-full flex flex-col">
      <div className="p-3 border-b space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search files..."
              className="pl-9 pr-8"
            />
            {query && (
              <button
                onClick={clearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button onClick={handleSearch} disabled={loading || query.length < 2}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
          </Button>
          {onClose && (
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <Tabs value={searchType} onValueChange={(v) => setSearchType(v as "filename" | "content")}>
          <TabsList className="w-full">
            <TabsTrigger value="filename" className="flex-1">
              File Names
            </TabsTrigger>
            <TabsTrigger value="content" className="flex-1">
              File Contents
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex-1 overflow-y-auto">
        {error && (
          <div className="p-4 text-center text-red-500 text-sm">{error}</div>
        )}

        {searchType === "filename" && fileResults.length > 0 && (
          <div className="py-1">
            {fileResults.map((result, i) => (
              <button
                key={i}
                onClick={() => result.type === "file" && onSelectFile(result.path)}
                className={cn(
                  "w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 text-left",
                  result.type === "directory" && "opacity-70 cursor-default"
                )}
              >
                {result.type === "directory" ? (
                  <Folder className="h-4 w-4 text-yellow-600" />
                ) : (
                  <File className="h-4 w-4 text-gray-500" />
                )}
                <span className="truncate">{result.name}</span>
                <span className="text-xs text-muted-foreground truncate ml-auto">
                  {result.path.split("/").slice(-2, -1)[0]}
                </span>
              </button>
            ))}
          </div>
        )}

        {searchType === "content" && contentResults.length > 0 && (
          <div className="py-1">
            {contentResults.map((result, i) => (
              <button
                key={i}
                onClick={() => onSelectFile(result.path)}
                className="w-full flex flex-col gap-1 px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 text-left border-b"
              >
                <div className="flex items-center gap-2">
                  <FileCode className="h-4 w-4 text-gray-500" />
                  <span className="truncate font-medium">
                    {result.path.split("/").pop()}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Line {result.line}
                  </span>
                </div>
                <div className="pl-6 font-mono text-xs text-muted-foreground truncate">
                  {result.content}
                </div>
              </button>
            ))}
          </div>
        )}

        {!loading &&
          !error &&
          query.length >= 2 &&
          fileResults.length === 0 &&
          contentResults.length === 0 && (
            <div className="p-4 text-center text-muted-foreground text-sm">
              No results found
            </div>
          )}

        {!loading && !error && query.length < 2 && (
          <div className="p-4 text-center text-muted-foreground text-sm">
            Enter a search term to find files
          </div>
        )}
      </div>
    </div>
  );
}
