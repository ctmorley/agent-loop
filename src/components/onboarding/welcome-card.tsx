"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Rocket, X } from "lucide-react";

interface WelcomeCardProps {
  userName?: string;
  onDismiss: () => void;
  onCreateProject: () => void;
}

export function WelcomeCard({
  userName,
  onDismiss,
  onCreateProject,
}: WelcomeCardProps) {
  return (
    <Card className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-primary/20">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-primary/20 p-2">
              <Rocket className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">
                Welcome{userName ? `, ${userName.split(" ")[0]}` : ""}!
              </CardTitle>
              <CardDescription>
                Get started with your first autonomous development project
              </CardDescription>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onDismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <p className="text-sm text-muted-foreground flex-1">
            Create a project, define your requirements, and let our AI-powered
            loop build your software autonomously. Review and approve at each
            step.
          </p>
          <Button onClick={onCreateProject} className="shrink-0">
            Create Your First Project
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
