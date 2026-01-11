"use client";

import { useState } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import { useTheme } from "next-themes";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Check,
  X,
  FilePlus,
  FileCode,
  FileX,
  Copy,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface CodeChange {
  path: string;
  action: "create" | "modify" | "delete" | string;
  content?: string;
  diff?: string;
  description?: string;
}

interface Props {
  changes: CodeChange[];
  onApprove?: (change: CodeChange) => void;
  onReject?: (change: CodeChange) => void;
  onApproveAll?: () => void;
}

function getLanguageFromPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  const languageMap: Record<string, string> = {
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    jsx: "jsx",
    py: "python",
    go: "go",
    rs: "rust",
    css: "css",
    html: "html",
    json: "json",
    md: "markdown",
    yaml: "yaml",
    yml: "yaml",
  };
  return languageMap[ext] || "text";
}

function CodeChangeCard({
  change,
  onApprove,
  onReject,
}: {
  change: CodeChange;
  onApprove?: (change: CodeChange) => void;
  onReject?: (change: CodeChange) => void;
}) {
  const { theme } = useTheme();
  const [expanded, setExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const getActionBadge = () => {
    switch (change.action) {
      case "create":
        return (
          <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
            <FilePlus className="h-3 w-3 mr-1" />
            Create
          </Badge>
        );
      case "modify":
        return (
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
            <FileCode className="h-3 w-3 mr-1" />
            Modify
          </Badge>
        );
      case "delete":
        return (
          <Badge className="bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">
            <FileX className="h-3 w-3 mr-1" />
            Delete
          </Badge>
        );
    }
  };

  const handleCopy = async () => {
    if (change.content) {
      await navigator.clipboard.writeText(change.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const language = getLanguageFromPath(change.path);

  return (
    <Card>
      <CardHeader className="py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {getActionBadge()}
            <span className="font-mono text-sm">{change.path}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
            {onApprove && (
              <Button
                variant="outline"
                size="sm"
                className="text-green-600 hover:text-green-700 hover:bg-green-50"
                onClick={() => onApprove(change)}
              >
                <Check className="h-4 w-4 mr-1" />
                Apply
              </Button>
            )}
            {onReject && (
              <Button
                variant="outline"
                size="sm"
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={() => onReject(change)}
              >
                <X className="h-4 w-4 mr-1" />
                Skip
              </Button>
            )}
          </div>
        </div>
        {change.description && (
          <CardDescription className="mt-1">{change.description}</CardDescription>
        )}
      </CardHeader>

      {expanded && change.content && (
        <CardContent className="pt-0">
          <div className="relative">
            <Button
              variant="ghost"
              size="sm"
              className="absolute right-2 top-2 z-10"
              onClick={handleCopy}
            >
              {copied ? (
                <Check className="h-3 w-3 text-green-500" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </Button>
            <div className="max-h-[400px] overflow-auto rounded-md">
              <SyntaxHighlighter
                language={language}
                style={theme === "dark" ? oneDark : oneLight}
                showLineNumbers
                customStyle={{
                  margin: 0,
                  fontSize: "12px",
                  borderRadius: "6px",
                }}
              >
                {change.content}
              </SyntaxHighlighter>
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

export function CodeDiff({ changes, onApprove, onReject, onApproveAll }: Props) {
  if (changes.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        No code changes generated
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          {changes.length} file{changes.length !== 1 ? "s" : ""} to{" "}
          {changes.filter((c) => c.action === "create").length > 0 && "create"}
          {changes.filter((c) => c.action === "modify").length > 0 && "/modify"}
          {changes.filter((c) => c.action === "delete").length > 0 && "/delete"}
        </div>
        {onApproveAll && (
          <Button onClick={onApproveAll}>
            <Check className="h-4 w-4 mr-2" />
            Apply All Changes
          </Button>
        )}
      </div>

      <div className="space-y-3">
        {changes.map((change, index) => (
          <CodeChangeCard
            key={index}
            change={change}
            onApprove={onApprove}
            onReject={onReject}
          />
        ))}
      </div>
    </div>
  );
}
