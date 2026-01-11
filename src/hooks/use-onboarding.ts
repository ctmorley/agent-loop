"use client";

import { useState, useEffect, useCallback } from "react";

const ONBOARDING_KEY = "agent-loop-onboarding-complete";

export function useOnboarding() {
  const [isComplete, setIsComplete] = useState<boolean | null>(null);
  const [showWizard, setShowWizard] = useState(false);

  useEffect(() => {
    // Check localStorage on mount
    const stored = localStorage.getItem(ONBOARDING_KEY);
    const complete = stored === "true";
    setIsComplete(complete);

    // Show wizard if onboarding is not complete
    if (!complete) {
      setShowWizard(true);
    }
  }, []);

  const completeOnboarding = useCallback(() => {
    localStorage.setItem(ONBOARDING_KEY, "true");
    setIsComplete(true);
    setShowWizard(false);
  }, []);

  const resetOnboarding = useCallback(() => {
    localStorage.removeItem(ONBOARDING_KEY);
    setIsComplete(false);
    setShowWizard(true);
  }, []);

  const dismissWizard = useCallback(() => {
    setShowWizard(false);
  }, []);

  return {
    isComplete,
    showWizard,
    completeOnboarding,
    resetOnboarding,
    dismissWizard,
  };
}
