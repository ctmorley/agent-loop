"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Upload, FileText, Wand2 } from "lucide-react";
import { parseMarkdownPrd, generatePrdTemplate } from "@/lib/markdown";

interface Props {
  projectId: string;
  orgSlug: string;
}

export function MarkdownUploader({ projectId, orgSlug }: Props) {
  const router = useRouter();
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{
    title: string;
    stories: { title: string; description: string }[];
  } | null>(null);

  const handleFileUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        setMarkdown(content);
        handlePreview(content);
      };
      reader.readAsText(file);
    },
    []
  );

  const handlePreview = (content: string) => {
    try {
      const parsed = parseMarkdownPrd(content);
      setPreview({
        title: parsed.title,
        stories: parsed.stories.map((s) => ({
          title: s.title,
          description: s.description,
        })),
      });
      setError("");
    } catch (err) {
      setError("Failed to parse markdown. Please check the format.");
      setPreview(null);
    }
  };

  const handleImport = async () => {
    if (!markdown.trim()) {
      setError("Please enter or upload markdown content");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const parsed = parseMarkdownPrd(markdown);

      // Create stories via API
      const response = await fetch("/api/stories/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          stories: parsed.stories,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to import stories");
      } else {
        router.refresh();
        setMarkdown("");
        setPreview(null);
      }
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const loadTemplate = () => {
    const template = generatePrdTemplate("My Project");
    setMarkdown(template);
    handlePreview(template);
  };

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex gap-2">
        <label className="flex-1">
          <input
            type="file"
            accept=".md,.markdown,.txt"
            onChange={handleFileUpload}
            className="hidden"
          />
          <Button variant="outline" className="w-full" asChild>
            <span>
              <Upload className="mr-2 h-4 w-4" />
              Upload .md File
            </span>
          </Button>
        </label>
        <Button variant="outline" onClick={loadTemplate}>
          <FileText className="mr-2 h-4 w-4" />
          Load Template
        </Button>
      </div>

      <Textarea
        placeholder="Paste your markdown PRD here, or upload a file above..."
        value={markdown}
        onChange={(e) => {
          setMarkdown(e.target.value);
          if (e.target.value.length > 50) {
            handlePreview(e.target.value);
          }
        }}
        rows={12}
        className="font-mono text-sm"
      />

      {preview && preview.stories.length > 0 && (
        <div className="border rounded-lg p-4 bg-gray-50 dark:bg-gray-900">
          <p className="font-medium mb-2">Preview: {preview.stories.length} stories detected</p>
          <ul className="space-y-1 text-sm">
            {preview.stories.slice(0, 5).map((story, i) => (
              <li key={i} className="text-muted-foreground">
                {i + 1}. {story.title}
              </li>
            ))}
            {preview.stories.length > 5 && (
              <li className="text-muted-foreground">
                ...and {preview.stories.length - 5} more
              </li>
            )}
          </ul>
        </div>
      )}

      <Button
        onClick={handleImport}
        disabled={loading || !markdown.trim()}
        className="w-full"
      >
        <Wand2 className="mr-2 h-4 w-4" />
        {loading ? "Importing..." : "Import Stories"}
      </Button>
    </div>
  );
}
