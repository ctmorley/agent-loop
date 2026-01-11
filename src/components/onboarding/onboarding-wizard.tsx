"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  CheckCircle2,
  Building2,
  FolderKanban,
  FileText,
  Rocket,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";

interface OnboardingWizardProps {
  open: boolean;
  onComplete: () => void;
  hasOrganization: boolean;
  organizationSlug?: string;
}

const steps = [
  {
    id: "welcome",
    title: "Welcome to Agent Loop",
    description:
      "Let's get you started with autonomous software development. We'll guide you through the basics.",
    icon: Rocket,
  },
  {
    id: "organization",
    title: "Create Your Organization",
    description:
      "Organizations help you manage teams and projects. Start by creating one for your team or company.",
    icon: Building2,
  },
  {
    id: "project",
    title: "Start a Project",
    description:
      "Projects contain your codebase and user stories. Create your first project to begin building.",
    icon: FolderKanban,
  },
  {
    id: "stories",
    title: "Define Your Requirements",
    description:
      "Use the PRD Builder to describe what you want to build. Our AI will help break it down into actionable stories.",
    icon: FileText,
  },
  {
    id: "complete",
    title: "You're All Set!",
    description:
      "You're ready to start building with Agent Loop. Let the autonomous loop handle the implementation.",
    icon: CheckCircle2,
  },
];

export function OnboardingWizard({
  open,
  onComplete,
  hasOrganization,
  organizationSlug,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const progress = ((currentStep + 1) / steps.length) * 100;

  const step = steps[currentStep];
  const StepIcon = step.icon;

  const handleNext = () => {
    if (currentStep === steps.length - 1) {
      onComplete();
      return;
    }

    // Handle specific step actions
    if (step.id === "organization" && !hasOrganization) {
      // Skip to organization creation
      router.push("/admin/organizations/new");
      onComplete();
      return;
    }

    if (step.id === "project" && hasOrganization && organizationSlug) {
      router.push(`/org/${organizationSlug}/projects/new`);
      onComplete();
      return;
    }

    setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
  };

  const handlePrev = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  };

  const handleSkip = () => {
    onComplete();
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-lg [&>button]:hidden">
        <DialogHeader>
          <div className="flex items-center justify-center mb-4">
            <div className="rounded-full bg-primary/10 p-4">
              <StepIcon className="h-8 w-8 text-primary" />
            </div>
          </div>
          <DialogTitle className="text-center text-xl">{step.title}</DialogTitle>
          <DialogDescription className="text-center">
            {step.description}
          </DialogDescription>
        </DialogHeader>

        <div className="py-6">
          <Progress value={progress} className="h-2" />
          <p className="text-xs text-muted-foreground text-center mt-2">
            Step {currentStep + 1} of {steps.length}
          </p>
        </div>

        {/* Step-specific content */}
        {step.id === "welcome" && (
          <div className="space-y-3 px-4">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-green-100 dark:bg-green-900/30 p-2">
                <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
              </div>
              <span className="text-sm">Describe what you want to build</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-green-100 dark:bg-green-900/30 p-2">
                <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
              </div>
              <span className="text-sm">AI generates implementation plans</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-green-100 dark:bg-green-900/30 p-2">
                <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
              </div>
              <span className="text-sm">Review, approve, and iterate</span>
            </div>
          </div>
        )}

        {step.id === "complete" && (
          <div className="text-center space-y-4 px-4">
            <div className="rounded-full bg-green-100 dark:bg-green-900/30 p-4 inline-flex">
              <CheckCircle2 className="h-12 w-12 text-green-600 dark:text-green-400" />
            </div>
            <p className="text-sm text-muted-foreground">
              Click &quot;Get Started&quot; to go to your dashboard and begin your first
              project.
            </p>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="ghost" onClick={handleSkip} className="order-3 sm:order-1">
            Skip tour
          </Button>
          <div className="flex gap-2 order-1 sm:order-2">
            {currentStep > 0 && (
              <Button variant="outline" onClick={handlePrev}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            )}
            <Button onClick={handleNext}>
              {currentStep === steps.length - 1 ? (
                "Get Started"
              ) : (
                <>
                  {step.id === "organization" && !hasOrganization
                    ? "Create Organization"
                    : step.id === "project" && hasOrganization
                    ? "Create Project"
                    : "Next"}
                  <ArrowRight className="h-4 w-4 ml-2" />
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
