"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Github,
  Search,
  Loader2,
  Lock,
  Globe,
  Star,
  GitFork,
  Check,
} from "lucide-react";

interface Repo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  private: boolean;
  html_url: string;
  clone_url: string;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  updated_at: string;
}

interface Props {
  projectId: string;
  currentRepo?: string;
  onSelect: (repo: Repo) => void;
}

export function RepoSelector({ projectId, currentRepo, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [search, setSearch] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      fetchRepos();
    }
  }, [open]);

  const fetchRepos = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/github/repos?per_page=100&sort=updated");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setRepos(data.repos || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleClone = async (repo: Repo) => {
    setCloning(true);
    setError("");
    try {
      const response = await fetch("/api/github/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          repoUrl: repo.html_url,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      onSelect(repo);
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCloning(false);
    }
  };

  const handleCloneUrl = async () => {
    if (!urlInput.trim()) return;

    setCloning(true);
    setError("");
    try {
      // First validate the URL
      const checkResponse = await fetch(
        `/api/github/repos?url=${encodeURIComponent(urlInput)}`
      );
      const checkData = await checkResponse.json();

      if (!checkResponse.ok) {
        throw new Error(checkData.error);
      }

      // Clone the repo
      const response = await fetch("/api/github/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          repoUrl: urlInput,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      onSelect(checkData.repo);
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCloning(false);
    }
  };

  const filteredRepos = repos.filter(
    (repo) =>
      repo.name.toLowerCase().includes(search.toLowerCase()) ||
      repo.full_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Github className="h-4 w-4 mr-2" />
          {currentRepo ? "Change Repository" : "Connect Repository"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Select Repository</DialogTitle>
          <DialogDescription>
            Choose a repository to clone or enter a URL
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* URL Input */}
          <div className="flex gap-2">
            <Input
              placeholder="https://github.com/owner/repo"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              disabled={cloning}
            />
            <Button
              onClick={handleCloneUrl}
              disabled={!urlInput.trim() || cloning}
            >
              {cloning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Clone"
              )}
            </Button>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">
                Or select from your repos
              </span>
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search repositories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Error */}
          {error && (
            <div className="text-sm text-red-600 bg-red-50 dark:bg-red-950 p-3 rounded-lg">
              {error}
            </div>
          )}

          {/* Repo List */}
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ScrollArea className="h-[300px]">
              <div className="space-y-2">
                {filteredRepos.map((repo) => (
                  <Card
                    key={repo.id}
                    className={`cursor-pointer hover:bg-muted/50 transition-colors ${
                      currentRepo === repo.html_url ? "ring-2 ring-primary" : ""
                    }`}
                    onClick={() => !cloning && handleClone(repo)}
                  >
                    <CardContent className="p-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            {repo.private ? (
                              <Lock className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <Globe className="h-4 w-4 text-muted-foreground" />
                            )}
                            <span className="font-medium truncate">
                              {repo.full_name}
                            </span>
                            {currentRepo === repo.html_url && (
                              <Check className="h-4 w-4 text-green-600" />
                            )}
                          </div>
                          {repo.description && (
                            <p className="text-sm text-muted-foreground mt-1 truncate">
                              {repo.description}
                            </p>
                          )}
                          <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                            {repo.language && (
                              <span className="flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-blue-500" />
                                {repo.language}
                              </span>
                            )}
                            <span className="flex items-center gap-1">
                              <Star className="h-3 w-3" />
                              {repo.stargazers_count}
                            </span>
                            <span className="flex items-center gap-1">
                              <GitFork className="h-3 w-3" />
                              {repo.forks_count}
                            </span>
                          </div>
                        </div>
                        {cloning && currentRepo !== repo.html_url && (
                          <Badge variant="outline">Select</Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {filteredRepos.length === 0 && !loading && (
                  <div className="text-center py-8 text-muted-foreground">
                    No repositories found
                  </div>
                )}
              </div>
            </ScrollArea>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
