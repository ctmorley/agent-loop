"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, XCircle, Clock } from "lucide-react";

interface QualityResult {
  name: string;
  passed: boolean;
  output: string;
  errors: string[];
  warnings?: string[];
  duration: number;
}

interface Props {
  results: QualityResult[];
}

export function QualityResults({ results }: Props) {
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 text-sm">
        <span className="flex items-center gap-1 text-green-600">
          <CheckCircle className="h-4 w-4" />
          {passedCount} passed
        </span>
        {failedCount > 0 && (
          <span className="flex items-center gap-1 text-red-600">
            <XCircle className="h-4 w-4" />
            {failedCount} failed
          </span>
        )}
      </div>

      <Accordion type="single" collapsible className="w-full">
        {results.map((result, index) => (
          <AccordionItem key={index} value={`item-${index}`}>
            <AccordionTrigger className="hover:no-underline">
              <div className="flex items-center gap-3 flex-1">
                {result.passed ? (
                  <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
                )}
                <span className="font-medium">{result.name}</span>
                <Badge variant={result.passed ? "default" : "destructive"}>
                  {result.passed ? "Passed" : "Failed"}
                </Badge>
                <span className="text-xs text-muted-foreground flex items-center gap-1 ml-auto mr-4">
                  <Clock className="h-3 w-3" />
                  {formatDuration(result.duration)}
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <div className="space-y-3 pt-2">
                {result.errors.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-red-600 mb-1">
                      Errors ({result.errors.length})
                    </p>
                    <div className="bg-red-50 dark:bg-red-950 rounded-lg p-3 max-h-40 overflow-y-auto">
                      <pre className="text-xs text-red-700 dark:text-red-300 whitespace-pre-wrap">
                        {result.errors.join("\n")}
                      </pre>
                    </div>
                  </div>
                )}

                {result.warnings && result.warnings.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-yellow-600 mb-1">
                      Warnings ({result.warnings.length})
                    </p>
                    <div className="bg-yellow-50 dark:bg-yellow-950 rounded-lg p-3 max-h-40 overflow-y-auto">
                      <pre className="text-xs text-yellow-700 dark:text-yellow-300 whitespace-pre-wrap">
                        {result.warnings.join("\n")}
                      </pre>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-sm font-medium mb-1">Output</p>
                  <div className="bg-muted rounded-lg p-3 max-h-60 overflow-y-auto">
                    <pre className="text-xs whitespace-pre-wrap font-mono">
                      {result.output || "No output"}
                    </pre>
                  </div>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}
