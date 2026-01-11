"use client";

import { useState, useEffect } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Copy,
  Check,
  X,
  FileCode,
  Loader2,
  ExternalLink,
} from "lucide-react";

interface Props {
  projectId: string;
  filePath: string | null;
  onClose?: () => void;
}

interface FileContent {
  path: string;
  name: string;
  content: string;
  language: string;
  size: number;
  modified: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

export function FileViewer({ projectId, filePath, onClose }: Props) {
  const { theme } = useTheme();
  const [file, setFile] = useState<FileContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!filePath) {
      setFile(null);
      return;
    }

    const fetchFile = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/files/content?projectId=${projectId}&path=${encodeURIComponent(filePath)}`
        );
        const data = await response.json();

        if (!response.ok) {
          setError(data.error || "Failed to load file");
          setFile(null);
        } else {
          setFile(data);
        }
      } catch {
        setError("Failed to load file");
        setFile(null);
      } finally {
        setLoading(false);
      }
    };

    fetchFile();
  }, [projectId, filePath]);

  const handleCopy = async () => {
    if (!file) return;
    await navigator.clipboard.writeText(file.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!filePath) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        <div className="text-center">
          <FileCode className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>Select a file to view its contents</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center text-red-500">
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!file) {
    return null;
  }

  const lineCount = file.content.split("\n").length;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b bg-gray-50 dark:bg-gray-900">
        <div className="flex items-center gap-3 min-w-0">
          <FileCode className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
          <span className="font-medium truncate">{file.name}</span>
          <Badge variant="secondary" className="text-xs">
            {file.language}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {lineCount} lines &bull; {formatBytes(file.size)}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-7"
          >
            {copied ? (
              <Check className="h-3 w-3 text-green-500" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </Button>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose} className="h-7">
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        <SyntaxHighlighter
          language={file.language}
          style={theme === "dark" ? oneDark : oneLight}
          showLineNumbers
          wrapLines
          customStyle={{
            margin: 0,
            padding: "1rem",
            fontSize: "13px",
            minHeight: "100%",
            background: theme === "dark" ? "#1e1e1e" : "#fafafa",
          }}
          lineNumberStyle={{
            minWidth: "3em",
            paddingRight: "1em",
            color: theme === "dark" ? "#666" : "#999",
            userSelect: "none",
          }}
        >
          {file.content}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}
