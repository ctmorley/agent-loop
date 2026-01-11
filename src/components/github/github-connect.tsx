"use client";

import { useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Github, Check, Loader2, ExternalLink } from "lucide-react";

interface GitHubUser {
  login: string;
  name: string | null;
  avatar_url: string;
}

interface Props {
  onStatusChange?: (connected: boolean) => void;
}

export function GitHubConnect({ onStatusChange }: Props) {
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [user, setUser] = useState<GitHubUser | null>(null);

  useEffect(() => {
    checkStatus();
  }, []);

  const checkStatus = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/github/status");
      const data = await response.json();

      setConnected(data.connected);
      setUser(data.user || null);
      onStatusChange?.(data.connected);
    } catch {
      setConnected(false);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = () => {
    signIn("github", { callbackUrl: window.location.href });
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6 flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (connected && user) {
    return (
      <Card>
        <CardHeader className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Github className="h-5 w-5" />
              <div>
                <CardTitle className="text-sm">GitHub Connected</CardTitle>
                <CardDescription className="text-xs">
                  Signed in as @{user.login}
                </CardDescription>
              </div>
            </div>
            <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
              <Check className="h-3 w-3 mr-1" />
              Connected
            </Badge>
          </div>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Github className="h-5 w-5" />
            <div>
              <CardTitle className="text-sm">Connect GitHub</CardTitle>
              <CardDescription className="text-xs">
                Clone repos, push changes, and create PRs
              </CardDescription>
            </div>
          </div>
          <Button onClick={handleConnect} size="sm">
            <Github className="h-4 w-4 mr-2" />
            Connect
          </Button>
        </div>
      </CardHeader>
    </Card>
  );
}
