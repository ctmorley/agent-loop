"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, Loader2 } from "lucide-react";

interface PlanFeatures {
  name: string;
  description: string;
  price: number | null;
  features: string[];
}

interface Props {
  plan: PlanFeatures;
  planKey: string;
  currentPlan?: string;
  onSelect: (planKey: string) => void;
  loading?: boolean;
  recommended?: boolean;
}

export function PricingCard({
  plan,
  planKey,
  currentPlan,
  onSelect,
  loading,
  recommended,
}: Props) {
  const isCurrent = currentPlan === planKey;
  const isDowngrade =
    currentPlan &&
    ["ENTERPRISE", "PRO", "STARTER"].indexOf(currentPlan) >
      ["ENTERPRISE", "PRO", "STARTER"].indexOf(planKey);

  return (
    <Card
      className={`relative flex flex-col ${
        recommended ? "border-primary shadow-lg" : ""
      } ${isCurrent ? "ring-2 ring-primary" : ""}`}
    >
      {recommended && (
        <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">
          Recommended
        </Badge>
      )}

      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          {plan.name}
          {isCurrent && (
            <Badge variant="outline" className="ml-2">
              Current
            </Badge>
          )}
        </CardTitle>
        <CardDescription>{plan.description}</CardDescription>
      </CardHeader>

      <CardContent className="flex-1">
        <div className="mb-6">
          {plan.price === null ? (
            <div className="text-3xl font-bold">Custom</div>
          ) : plan.price === 0 ? (
            <div className="text-3xl font-bold">Free</div>
          ) : (
            <div>
              <span className="text-3xl font-bold">${plan.price}</span>
              <span className="text-muted-foreground">/month</span>
            </div>
          )}
        </div>

        <ul className="space-y-2">
          {plan.features.map((feature, index) => (
            <li key={index} className="flex items-start gap-2">
              <Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
              <span className="text-sm">{feature}</span>
            </li>
          ))}
        </ul>
      </CardContent>

      <CardFooter>
        {isCurrent ? (
          <Button className="w-full" variant="outline" disabled>
            Current Plan
          </Button>
        ) : planKey === "FREE" ? (
          <Button
            className="w-full"
            variant="outline"
            onClick={() => onSelect(planKey)}
            disabled={loading}
          >
            {isDowngrade ? "Downgrade" : "Get Started"}
          </Button>
        ) : planKey === "ENTERPRISE" ? (
          <Button
            className="w-full"
            variant="outline"
            onClick={() => onSelect(planKey)}
          >
            Contact Sales
          </Button>
        ) : (
          <Button
            className="w-full"
            onClick={() => onSelect(planKey)}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isDowngrade ? (
              "Downgrade"
            ) : (
              "Upgrade"
            )}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
