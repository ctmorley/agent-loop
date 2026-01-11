"use client";

import { createContext, useContext, ReactNode } from "react";
import { useOnboarding } from "@/hooks/use-onboarding";
import { OnboardingWizard } from "./onboarding-wizard";

interface OnboardingContextType {
  isComplete: boolean | null;
  showWizard: boolean;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
  dismissWizard: () => void;
}

const OnboardingContext = createContext<OnboardingContextType | null>(null);

interface OnboardingProviderProps {
  children: ReactNode;
  hasOrganization: boolean;
  organizationSlug?: string;
}

export function OnboardingProvider({
  children,
  hasOrganization,
  organizationSlug,
}: OnboardingProviderProps) {
  const onboarding = useOnboarding();

  return (
    <OnboardingContext.Provider value={onboarding}>
      {children}
      {onboarding.showWizard && onboarding.isComplete === false && (
        <OnboardingWizard
          open={onboarding.showWizard}
          onComplete={onboarding.completeOnboarding}
          hasOrganization={hasOrganization}
          organizationSlug={organizationSlug}
        />
      )}
    </OnboardingContext.Provider>
  );
}

export function useOnboardingContext() {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error("useOnboardingContext must be used within OnboardingProvider");
  }
  return context;
}
