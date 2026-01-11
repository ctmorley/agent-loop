"use client";

import { useState, useEffect, useCallback } from "react";
import { FileTree } from "./file-tree";
import { FileViewer } from "./file-viewer";
import { FileSearch } from "./file-search";
import { Button } from "@/components/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Search, X, RefreshCw, Loader2 } from "lucide-react";

interface FileNode {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: FileNode[];
  size?: number;
  extension?: string;
}

interface Props {
  projectId: string;
}

export function FilesExplorer({ projectId }: Props) {
  const [files, setFiles] = useState<FileNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [showSearch, setShowSearch] = useState(false);

  const fetchFiles = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/files?projectId=${projectId}`);
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to load files");
        setFiles([]);
      } else {
        setFiles(data.files);
      }
    } catch {
      setError("Failed to load files");
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  const handleSelectFile = (path: string) => {
    setSelectedFile(path);
    setShowSearch(false);
  };

  if (error) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 mb-4">{error}</p>
          <Button onClick={fetchFiles}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full border rounded-lg overflow-hidden">
      <ResizablePanelGroup orientation="horizontal">
        {/* Left panel: File tree or Search */}
        <ResizablePanel defaultSize={25} minSize={15} maxSize={40}>
          <div className="h-full flex flex-col border-r">
            <div className="flex items-center justify-between px-3 py-2 border-b bg-gray-50 dark:bg-gray-900">
              <span className="text-sm font-medium">
                {showSearch ? "Search" : "Explorer"}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => setShowSearch(!showSearch)}
                >
                  {showSearch ? (
                    <X className="h-4 w-4" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </Button>
                {!showSearch && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0"
                    onClick={fetchFiles}
                    disabled={loading}
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                  </Button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-hidden">
              {showSearch ? (
                <FileSearch
                  projectId={projectId}
                  onSelectFile={handleSelectFile}
                />
              ) : (
                <FileTree
                  files={files}
                  selectedPath={selectedFile || undefined}
                  onSelectFile={handleSelectFile}
                  loading={loading}
                />
              )}
            </div>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Right panel: File viewer */}
        <ResizablePanel defaultSize={75}>
          <FileViewer
            projectId={projectId}
            filePath={selectedFile}
            onClose={() => setSelectedFile(null)}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
