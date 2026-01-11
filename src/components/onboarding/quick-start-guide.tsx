"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Building2,
  FolderKanban,
  FileText,
  Play,
  CheckCircle2,
  Circle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface QuickStartStep {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  href: string;
  actionLabel: string;
}

interface QuickStartGuideProps {
  hasOrganization: boolean;
  hasProject: boolean;
  hasStories: boolean;
  organizationSlug?: string;
  projectId?: string;
}

export function QuickStartGuide({
  hasOrganization,
  hasProject,
  hasStories,
  organizationSlug,
  projectId,
}: QuickStartGuideProps) {
  const [expanded, setExpanded] = useState(true);

  const steps: QuickStartStep[] = [
    {
      id: "organization",
      title: "Create an Organization",
      description: "Set up your team or company workspace",
      icon: Building2,
      href: "/admin/organizations/new",
      actionLabel: "Create Organization",
    },
    {
      id: "project",
      title: "Start a Project",
      description: "Create a project for your codebase",
      icon: FolderKanban,
      href: organizationSlug
        ? `/org/${organizationSlug}/projects/new`
        : "/dashboard",
      actionLabel: "Create Project",
    },
    {
      id: "stories",
      title: "Define Requirements",
      description: "Use the PRD Builder to create user stories",
      icon: FileText,
      href:
        organizationSlug && projectId
          ? `/org/${organizationSlug}/projects/${projectId}/prd`
          : "/dashboard",
      actionLabel: "Open PRD Builder",
    },
    {
      id: "run",
      title: "Run the Loop",
      description: "Let AI implement your stories automatically",
      icon: Play,
      href:
        organizationSlug && projectId
          ? `/org/${organizationSlug}/projects/${projectId}/run`
          : "/dashboard",
      actionLabel: "Start Implementation",
    },
  ];

  const getStepStatus = (stepId: string): "complete" | "current" | "pending" => {
    switch (stepId) {
      case "organization":
        return hasOrganization ? "complete" : "current";
      case "project":
        if (!hasOrganization) return "pending";
        return hasProject ? "complete" : "current";
      case "stories":
        if (!hasProject) return "pending";
        return hasStories ? "complete" : "current";
      case "run":
        if (!hasStories) return "pending";
        return "current";
      default:
        return "pending";
    }
  };

  const completedSteps = steps.filter(
    (step) => getStepStatus(step.id) === "complete"
  ).length;

  // Hide if all steps complete
  if (completedSteps === steps.length) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Quick Start Guide</CardTitle>
            <CardDescription>
              {completedSteps} of {steps.length} steps completed
            </CardDescription>
          </div>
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
        </div>
      </CardHeader>
      {expanded && (
        <CardContent>
          <div className="space-y-3">
            {steps.map((step, index) => {
              const status = getStepStatus(step.id);
              const StepIcon = step.icon;

              return (
                <div
                  key={step.id}
                  className={cn(
                    "flex items-start gap-3 p-3 rounded-lg transition-colors",
                    status === "current" && "bg-muted",
                    status === "pending" && "opacity-50"
                  )}
                >
                  <div className="mt-0.5">
                    {status === "complete" ? (
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                    ) : status === "current" ? (
                      <Circle className="h-5 w-5 text-primary fill-primary/20" />
                    ) : (
                      <Circle className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <StepIcon className="h-4 w-4 text-muted-foreground" />
                      <span
                        className={cn(
                          "font-medium text-sm",
                          status === "complete" && "line-through text-muted-foreground"
                        )}
                      >
                        {step.title}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {step.description}
                    </p>
                  </div>
                  {status === "current" && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={step.href}>{step.actionLabel}</Link>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
