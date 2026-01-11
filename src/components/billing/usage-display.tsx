"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Loader2, TrendingUp, AlertTriangle } from "lucide-react";

interface UsageData {
  allowed: boolean;
  remaining: number;
  limit: number;
  used: number;
}

interface Props {
  orgId: string;
}

export function UsageDisplay({ orgId }: Props) {
  const [loading, setLoading] = useState(true);
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchUsage();
  }, [orgId]);

  const fetchUsage = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/billing?orgId=${orgId}&action=subscription`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setUsage(data.usage);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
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

  if (error || !usage) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-muted-foreground">
          {error || "Unable to load usage data"}
        </CardContent>
      </Card>
    );
  }

  const isUnlimited = usage.limit === -1;
  const usagePercent = isUnlimited ? 0 : (usage.used / usage.limit) * 100;
  const isNearLimit = usagePercent >= 80;
  const isOverLimit = usagePercent >= 100;

  const formatTokens = (tokens: number) => {
    if (tokens === -1) return "Unlimited";
    if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M`;
    if (tokens >= 1000) return `${(tokens / 1000).toFixed(0)}K`;
    return tokens.toString();
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm">Token Usage</CardTitle>
            <CardDescription className="text-xs">
              This billing period
            </CardDescription>
          </div>
          {isOverLimit && (
            <Badge variant="destructive">
              <AlertTriangle className="h-3 w-3 mr-1" />
              Limit Reached
            </Badge>
          )}
          {isNearLimit && !isOverLimit && (
            <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
              <TrendingUp className="h-3 w-3 mr-1" />
              Near Limit
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Used</span>
            <span className="font-medium">
              {formatTokens(usage.used)}
              {!isUnlimited && (
                <span className="text-muted-foreground">
                  {" "}
                  / {formatTokens(usage.limit)}
                </span>
              )}
            </span>
          </div>

          {!isUnlimited && (
            <Progress
              value={Math.min(usagePercent, 100)}
              className={`h-2 ${
                isOverLimit
                  ? "[&>div]:bg-red-500"
                  : isNearLimit
                  ? "[&>div]:bg-yellow-500"
                  : ""
              }`}
            />
          )}

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {isUnlimited
                ? "Unlimited tokens"
                : `${formatTokens(Math.max(0, usage.remaining))} remaining`}
            </span>
            {!isUnlimited && <span>{usagePercent.toFixed(0)}%</span>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
