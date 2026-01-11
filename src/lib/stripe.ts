import Stripe from "stripe";
import { db } from "./db";

// Initialize Stripe client (lazy initialization to handle build time)
let _stripe: Stripe | null = null;

function getStripeClient(): Stripe {
  if (!_stripe) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY is not set");
    }
    _stripe = new Stripe(secretKey, {
      apiVersion: "2025-12-15.clover",
      typescript: true,
    });
  }
  return _stripe;
}

// Export stripe as a getter proxy for lazy initialization
export const stripe = new Proxy({} as Stripe, {
  get(_, prop) {
    return getStripeClient()[prop as keyof Stripe];
  },
});

// Subscription plan configuration
export const SUBSCRIPTION_PLANS = {
  FREE: {
    name: "Free",
    description: "For individuals getting started",
    price: 0,
    priceId: null,
    features: [
      "1 organization",
      "1 project",
      "2 team members",
      "50,000 tokens/month",
      "Community support",
    ],
    limits: {
      organizations: 1,
      projects: 1,
      members: 2,
      tokensPerMonth: 50000,
    },
  },
  STARTER: {
    name: "Starter",
    description: "For small teams",
    price: 29,
    priceId: process.env.STRIPE_STARTER_PRICE_ID,
    features: [
      "1 organization",
      "5 projects",
      "5 team members",
      "500,000 tokens/month",
      "Email support",
      "GitHub integration",
    ],
    limits: {
      organizations: 1,
      projects: 5,
      members: 5,
      tokensPerMonth: 500000,
    },
  },
  PRO: {
    name: "Pro",
    description: "For growing teams",
    price: 99,
    priceId: process.env.STRIPE_PRO_PRICE_ID,
    features: [
      "3 organizations",
      "25 projects",
      "20 team members",
      "2,000,000 tokens/month",
      "Priority support",
      "GitHub integration",
      "Advanced analytics",
    ],
    limits: {
      organizations: 3,
      projects: 25,
      members: 20,
      tokensPerMonth: 2000000,
    },
  },
  ENTERPRISE: {
    name: "Enterprise",
    description: "For large organizations",
    price: null, // Custom pricing
    priceId: process.env.STRIPE_ENTERPRISE_PRICE_ID,
    features: [
      "Unlimited organizations",
      "Unlimited projects",
      "Unlimited team members",
      "Custom token limits",
      "Dedicated support",
      "SSO/SAML",
      "Custom integrations",
      "SLA guarantee",
    ],
    limits: {
      organizations: -1, // Unlimited
      projects: -1,
      members: -1,
      tokensPerMonth: -1,
    },
  },
} as const;

export type PlanType = keyof typeof SUBSCRIPTION_PLANS;

/**
 * Create or get Stripe customer for an organization
 */
export async function getOrCreateStripeCustomer(
  organizationId: string
): Promise<string> {
  const subscription = await db.subscription.findUnique({
    where: { organizationId },
    include: { organization: true },
  });

  if (subscription?.stripeCustomerId) {
    return subscription.stripeCustomerId;
  }

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    include: {
      memberships: {
        where: { role: "MANAGER" },
        include: { user: true },
        take: 1,
      },
    },
  });

  if (!organization) {
    throw new Error("Organization not found");
  }

  const managerEmail = organization.memberships[0]?.user.email;

  // Create Stripe customer
  const customer = await stripe.customers.create({
    name: organization.name,
    email: managerEmail,
    metadata: {
      organizationId,
      organizationSlug: organization.slug,
    },
  });

  // Create or update subscription record
  await db.subscription.upsert({
    where: { organizationId },
    create: {
      organizationId,
      stripeCustomerId: customer.id,
      plan: "FREE",
      status: "ACTIVE",
      includedTokens: SUBSCRIPTION_PLANS.FREE.limits.tokensPerMonth,
    },
    update: {
      stripeCustomerId: customer.id,
    },
  });

  return customer.id;
}

/**
 * Create a checkout session for subscription upgrade
 */
export async function createCheckoutSession(
  organizationId: string,
  plan: PlanType,
  successUrl: string,
  cancelUrl: string
): Promise<string> {
  const planConfig = SUBSCRIPTION_PLANS[plan];

  if (!planConfig.priceId) {
    throw new Error("This plan doesn't support self-service checkout");
  }

  const customerId = await getOrCreateStripeCustomer(organizationId);

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [
      {
        price: planConfig.priceId,
        quantity: 1,
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
    subscription_data: {
      metadata: {
        organizationId,
        plan,
      },
    },
    metadata: {
      organizationId,
      plan,
    },
  });

  if (!session.url) {
    throw new Error("Failed to create checkout session");
  }

  return session.url;
}

/**
 * Create a customer portal session for subscription management
 */
export async function createPortalSession(
  organizationId: string,
  returnUrl: string
): Promise<string> {
  const customerId = await getOrCreateStripeCustomer(organizationId);

  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });

  return session.url;
}

/**
 * Get subscription details for an organization
 */
export async function getSubscription(organizationId: string) {
  const subscription = await db.subscription.findUnique({
    where: { organizationId },
  });

  if (!subscription) {
    // Return free tier defaults
    return {
      plan: "FREE" as PlanType,
      status: "ACTIVE",
      includedTokens: SUBSCRIPTION_PLANS.FREE.limits.tokensPerMonth,
      usedTokens: 0,
      spendingLimit: null,
      currentPeriodEnd: null,
      limits: SUBSCRIPTION_PLANS.FREE.limits,
    };
  }

  return {
    ...subscription,
    limits: SUBSCRIPTION_PLANS[subscription.plan as PlanType]?.limits || SUBSCRIPTION_PLANS.FREE.limits,
  };
}

/**
 * Update subscription from Stripe webhook
 */
export async function updateSubscriptionFromStripe(
  stripeSubscriptionId: string,
  status: "ACTIVE" | "CANCELED" | "PAST_DUE" | "TRIALING",
  currentPeriodEnd: Date,
  plan?: PlanType
) {
  const subscription = await db.subscription.findFirst({
    where: { stripeSubscriptionId },
  });

  if (!subscription) {
    console.error(`Subscription not found for ${stripeSubscriptionId}`);
    return;
  }

  const updateData: {
    status: "ACTIVE" | "CANCELED" | "PAST_DUE" | "TRIALING";
    currentPeriodEnd: Date;
    plan?: "FREE" | "STARTER" | "PRO" | "ENTERPRISE";
    includedTokens?: number;
    usedTokens?: number;
  } = {
    status,
    currentPeriodEnd,
  };

  if (plan) {
    updateData.plan = plan;
    updateData.includedTokens = SUBSCRIPTION_PLANS[plan].limits.tokensPerMonth;
  }

  // Reset usage at period start
  if (status === "ACTIVE") {
    updateData.usedTokens = 0;
  }

  await db.subscription.update({
    where: { id: subscription.id },
    data: updateData,
  });
}

/**
 * Handle subscription created webhook
 */
export async function handleSubscriptionCreated(
  stripeSubscription: Stripe.Subscription
) {
  const organizationId = stripeSubscription.metadata.organizationId;
  const plan = stripeSubscription.metadata.plan as PlanType;

  if (!organizationId) {
    console.error("No organizationId in subscription metadata");
    return;
  }

  // Get current period end from subscription items
  const currentPeriodEnd = stripeSubscription.items?.data?.[0]?.current_period_end
    ? new Date(stripeSubscription.items.data[0].current_period_end * 1000)
    : new Date();

  await db.subscription.update({
    where: { organizationId },
    data: {
      stripeSubscriptionId: stripeSubscription.id,
      plan: plan || "STARTER",
      status: "ACTIVE",
      currentPeriodEnd,
      includedTokens: SUBSCRIPTION_PLANS[plan || "STARTER"].limits.tokensPerMonth,
      usedTokens: 0,
    },
  });
}

/**
 * Handle subscription updated webhook
 */
export async function handleSubscriptionUpdated(
  stripeSubscription: Stripe.Subscription
) {
  const statusMap: Record<string, "ACTIVE" | "CANCELED" | "PAST_DUE" | "TRIALING"> = {
    active: "ACTIVE",
    canceled: "CANCELED",
    past_due: "PAST_DUE",
    trialing: "TRIALING",
  };

  // Get current period end from subscription items
  const currentPeriodEnd = stripeSubscription.items?.data?.[0]?.current_period_end
    ? new Date(stripeSubscription.items.data[0].current_period_end * 1000)
    : new Date();

  await updateSubscriptionFromStripe(
    stripeSubscription.id,
    statusMap[stripeSubscription.status] || "ACTIVE",
    currentPeriodEnd,
    stripeSubscription.metadata.plan as PlanType
  );
}

/**
 * Handle subscription deleted webhook
 */
export async function handleSubscriptionDeleted(
  stripeSubscription: Stripe.Subscription
) {
  const subscription = await db.subscription.findFirst({
    where: { stripeSubscriptionId: stripeSubscription.id },
  });

  if (!subscription) {
    return;
  }

  // Downgrade to free plan
  await db.subscription.update({
    where: { id: subscription.id },
    data: {
      plan: "FREE",
      status: "CANCELED",
      stripeSubscriptionId: null,
      includedTokens: SUBSCRIPTION_PLANS.FREE.limits.tokensPerMonth,
    },
  });
}

/**
 * Record token usage
 */
export async function recordUsage(
  organizationId: string,
  projectId: string,
  inputTokens: number,
  outputTokens: number,
  model: string,
  storyId?: string
) {
  const totalTokens = inputTokens + outputTokens;

  // Create usage record
  await db.usageRecord.create({
    data: {
      organizationId,
      projectId,
      storyId,
      inputTokens,
      outputTokens,
      model,
    },
  });

  // Update subscription usage counter
  await db.subscription.update({
    where: { organizationId },
    data: {
      usedTokens: {
        increment: totalTokens,
      },
    },
  });

  return totalTokens;
}

/**
 * Check if organization has available tokens
 */
export async function checkUsageLimit(
  organizationId: string,
  estimatedTokens: number = 0
): Promise<{ allowed: boolean; remaining: number; limit: number; used: number }> {
  const subscription = await getSubscription(organizationId);

  // Unlimited for enterprise
  if (subscription.limits.tokensPerMonth === -1) {
    return {
      allowed: true,
      remaining: -1,
      limit: -1,
      used: subscription.usedTokens,
    };
  }

  const remaining = subscription.includedTokens - subscription.usedTokens;
  const allowed = remaining >= estimatedTokens;

  // Check spending limit if set
  if (subscription.spendingLimit !== null) {
    const withinSpendingLimit = subscription.usedTokens + estimatedTokens <= subscription.spendingLimit;
    return {
      allowed: allowed && withinSpendingLimit,
      remaining: Math.min(remaining, subscription.spendingLimit - subscription.usedTokens),
      limit: Math.min(subscription.includedTokens, subscription.spendingLimit),
      used: subscription.usedTokens,
    };
  }

  return {
    allowed,
    remaining,
    limit: subscription.includedTokens,
    used: subscription.usedTokens,
  };
}

/**
 * Set spending limit for an organization
 */
export async function setSpendingLimit(
  organizationId: string,
  limit: number | null
) {
  await db.subscription.update({
    where: { organizationId },
    data: { spendingLimit: limit },
  });
}

/**
 * Get usage statistics for an organization
 */
export async function getUsageStats(
  organizationId: string,
  startDate?: Date,
  endDate?: Date
) {
  const where: {
    organizationId: string;
    createdAt?: { gte?: Date; lte?: Date };
  } = { organizationId };

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = startDate;
    if (endDate) where.createdAt.lte = endDate;
  }

  const records = await db.usageRecord.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });

  const totalInputTokens = records.reduce((sum, r) => sum + r.inputTokens, 0);
  const totalOutputTokens = records.reduce((sum, r) => sum + r.outputTokens, 0);
  const totalTokens = totalInputTokens + totalOutputTokens;

  // Group by day
  const byDay = records.reduce((acc, record) => {
    const day = record.createdAt.toISOString().split("T")[0];
    if (!acc[day]) {
      acc[day] = { inputTokens: 0, outputTokens: 0, count: 0 };
    }
    acc[day].inputTokens += record.inputTokens;
    acc[day].outputTokens += record.outputTokens;
    acc[day].count += 1;
    return acc;
  }, {} as Record<string, { inputTokens: number; outputTokens: number; count: number }>);

  // Group by project
  const byProject = records.reduce((acc, record) => {
    if (!acc[record.projectId]) {
      acc[record.projectId] = { inputTokens: 0, outputTokens: 0, count: 0 };
    }
    acc[record.projectId].inputTokens += record.inputTokens;
    acc[record.projectId].outputTokens += record.outputTokens;
    acc[record.projectId].count += 1;
    return acc;
  }, {} as Record<string, { inputTokens: number; outputTokens: number; count: number }>);

  return {
    totalInputTokens,
    totalOutputTokens,
    totalTokens,
    recordCount: records.length,
    byDay,
    byProject,
  };
}
