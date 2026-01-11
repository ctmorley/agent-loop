"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle,
  Circle,
  FileCode,
  FilePlus,
  FileX,
  AlertTriangle,
} from "lucide-react";

interface PlanStep {
  description: string;
  files: string[];
  type: "create" | "modify" | "delete";
}

interface ImplementationPlan {
  summary: string;
  steps: PlanStep[];
  estimatedComplexity: "low" | "medium" | "high";
  considerations?: string[];
}

interface Props {
  plan: ImplementationPlan | string;
  currentStep?: number;
  completedSteps?: number[];
}

export function PlanViewer({ plan, currentStep, completedSteps = [] }: Props) {
  // Handle string plans (markdown)
  if (typeof plan === "string") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Implementation Plan</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap">
            {plan}
          </div>
        </CardContent>
      </Card>
    );
  }

  const getStepIcon = (step: PlanStep, index: number) => {
    if (completedSteps.includes(index)) {
      return <CheckCircle className="h-5 w-5 text-green-600" />;
    }
    if (currentStep === index) {
      return <Circle className="h-5 w-5 text-blue-600 animate-pulse" />;
    }
    return <Circle className="h-5 w-5 text-gray-300" />;
  };

  const getActionIcon = (type: string) => {
    switch (type) {
      case "create":
        return <FilePlus className="h-4 w-4 text-green-600" />;
      case "modify":
        return <FileCode className="h-4 w-4 text-blue-600" />;
      case "delete":
        return <FileX className="h-4 w-4 text-red-600" />;
      default:
        return <FileCode className="h-4 w-4" />;
    }
  };

  const getComplexityColor = (complexity: string) => {
    switch (complexity) {
      case "low":
        return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
      case "medium":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200";
      case "high":
        return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200";
      default:
        return "";
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg">Implementation Plan</CardTitle>
            <CardDescription>{plan.summary}</CardDescription>
          </div>
          <Badge className={getComplexityColor(plan.estimatedComplexity)}>
            {plan.estimatedComplexity} complexity
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Steps */}
        <div className="space-y-3">
          {plan.steps.map((step, index) => (
            <div
              key={index}
              className={`flex gap-3 p-3 rounded-lg border ${
                currentStep === index
                  ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                  : completedSteps.includes(index)
                  ? "border-green-500 bg-green-50 dark:bg-green-900/20"
                  : "border-gray-200 dark:border-gray-700"
              }`}
            >
              <div className="flex-shrink-0 pt-0.5">
                {getStepIcon(step, index)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm">{step.description}</p>
                {step.files.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {step.files.map((file, fileIndex) => (
                      <div
                        key={fileIndex}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-gray-100 dark:bg-gray-800 text-xs"
                      >
                        {getActionIcon(step.type)}
                        <span className="font-mono">{file}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Considerations */}
        {plan.considerations && plan.considerations.length > 0 && (
          <div className="mt-4 p-3 rounded-lg bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="h-4 w-4 text-yellow-600" />
              <span className="font-medium text-sm">Considerations</span>
            </div>
            <ul className="space-y-1">
              {plan.considerations.map((note, index) => (
                <li key={index} className="text-sm text-muted-foreground">
                  &bull; {note}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
