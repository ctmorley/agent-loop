"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { PricingCard } from "./pricing-card";
import { UsageDisplay } from "./usage-display";
import {
  CreditCard,
  Settings,
  Loader2,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";

interface Subscription {
  plan: string;
  status: string;
  includedTokens: number;
  usedTokens: number;
  spendingLimit: number | null;
  currentPeriodEnd: string | null;
}

interface Plans {
  [key: string]: {
    name: string;
    description: string;
    price: number | null;
    features: string[];
  };
}

interface Props {
  orgId: string;
  orgSlug: string;
}

export function BillingSettings({ orgId, orgSlug }: Props) {
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<Plans | null>(null);
  const [error, setError] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [spendingLimit, setSpendingLimit] = useState<string>("");
  const [limitDialogOpen, setLimitDialogOpen] = useState(false);
  const [limitLoading, setLimitLoading] = useState(false);

  useEffect(() => {
    fetchBillingData();
  }, [orgId]);

  const fetchBillingData = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/billing?orgId=${orgId}&action=subscription`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setSubscription(data.subscription);
      setPlans(data.plans);
      setSpendingLimit(
        data.subscription.spendingLimit?.toString() || ""
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleUpgrade = async (planKey: string) => {
    if (planKey === "ENTERPRISE") {
      // Redirect to contact page or open email
      window.location.href = `mailto:sales@agentloop.dev?subject=Enterprise Plan Inquiry&body=Organization: ${orgSlug}`;
      return;
    }

    if (planKey === "FREE") {
      // Open portal for downgrade
      handleOpenPortal();
      return;
    }

    setCheckoutLoading(true);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, plan: planKey }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      // Redirect to Stripe Checkout
      window.location.href = data.url;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleOpenPortal = async () => {
    setPortalLoading(true);
    try {
      const response = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      // Redirect to Stripe Portal
      window.location.href = data.url;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPortalLoading(false);
    }
  };

  const handleSetSpendingLimit = async () => {
    setLimitLoading(true);
    try {
      const limit = spendingLimit ? parseInt(spendingLimit) : null;

      const response = await fetch("/api/billing/limit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, limit }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error);
      }

      setLimitDialogOpen(false);
      fetchBillingData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLimitLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive">
        <CardContent className="py-6 text-center">
          <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-destructive" />
          <p className="text-destructive">{error}</p>
          <Button variant="outline" className="mt-4" onClick={fetchBillingData}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      {/* Current Plan & Usage */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              Current Plan
            </CardTitle>
            <CardDescription>
              Manage your subscription and billing
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-lg">
                  {plans?.[subscription?.plan || "FREE"]?.name || "Free"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {subscription?.status === "ACTIVE" ? (
                    <Badge variant="outline" className="bg-green-50 text-green-700">
                      Active
                    </Badge>
                  ) : subscription?.status === "PAST_DUE" ? (
                    <Badge variant="destructive">Past Due</Badge>
                  ) : subscription?.status === "CANCELED" ? (
                    <Badge variant="secondary">Canceled</Badge>
                  ) : (
                    <Badge variant="outline">
                      {subscription?.status || "Active"}
                    </Badge>
                  )}
                </p>
              </div>
              {subscription?.plan !== "FREE" && (
                <Button
                  variant="outline"
                  onClick={handleOpenPortal}
                  disabled={portalLoading}
                >
                  {portalLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Settings className="h-4 w-4 mr-2" />
                      Manage
                    </>
                  )}
                </Button>
              )}
            </div>

            {subscription?.currentPeriodEnd && (
              <p className="text-xs text-muted-foreground">
                Next billing date:{" "}
                {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </p>
            )}

            <Separator />

            {/* Spending Limit */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Spending Limit</p>
                <p className="text-xs text-muted-foreground">
                  {subscription?.spendingLimit
                    ? `${subscription.spendingLimit.toLocaleString()} tokens`
                    : "No limit set"}
                </p>
              </div>
              <Dialog open={limitDialogOpen} onOpenChange={setLimitDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="sm">
                    Set Limit
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Set Spending Limit</DialogTitle>
                    <DialogDescription>
                      Set a maximum token usage limit per billing period.
                      Leave empty to remove the limit.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="py-4">
                    <Label htmlFor="limit">Token Limit</Label>
                    <Input
                      id="limit"
                      type="number"
                      placeholder="e.g., 100000"
                      value={spendingLimit}
                      onChange={(e) => setSpendingLimit(e.target.value)}
                    />
                  </div>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setLimitDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleSetSpendingLimit}
                      disabled={limitLoading}
                    >
                      {limitLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Save"
                      )}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </CardContent>
        </Card>

        <UsageDisplay orgId={orgId} />
      </div>

      {/* Plan Comparison */}
      <div>
        <h3 className="text-lg font-semibold mb-4">Available Plans</h3>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {plans &&
            Object.entries(plans).map(([key, plan]) => (
              <PricingCard
                key={key}
                plan={plan}
                planKey={key}
                currentPlan={subscription?.plan}
                onSelect={handleUpgrade}
                loading={checkoutLoading}
                recommended={key === "PRO"}
              />
            ))}
        </div>
      </div>
    </div>
  );
}
