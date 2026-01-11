import { db } from "./db";
import { checkUsageLimit, recordUsage } from "./stripe";

export interface UsageContext {
  organizationId: string;
  projectId: string;
  storyId?: string;
}

/**
 * Check if organization can make an API call
 */
export async function canMakeApiCall(
  organizationId: string,
  estimatedTokens: number = 4000
): Promise<{ allowed: boolean; reason?: string }> {
  const usage = await checkUsageLimit(organizationId, estimatedTokens);

  if (!usage.allowed) {
    if (usage.limit === -1) {
      return { allowed: true }; // Unlimited
    }

    return {
      allowed: false,
      reason: `Token limit reached. Used ${usage.used.toLocaleString()} of ${usage.limit.toLocaleString()} tokens this period.`,
    };
  }

  return { allowed: true };
}

/**
 * Track API usage after a call
 */
export async function trackApiUsage(
  context: UsageContext,
  inputTokens: number,
  outputTokens: number,
  model: string = "claude-sonnet-4-20250514"
) {
  return recordUsage(
    context.organizationId,
    context.projectId,
    inputTokens,
    outputTokens,
    model,
    context.storyId
  );
}

/**
 * Get organization ID from project ID
 */
export async function getOrgIdFromProject(projectId: string): Promise<string | null> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });

  return project?.organizationId || null;
}

/**
 * Middleware to check usage before API calls
 */
export async function withUsageCheck<T>(
  organizationId: string,
  fn: () => Promise<T>,
  estimatedTokens: number = 4000
): Promise<T> {
  const check = await canMakeApiCall(organizationId, estimatedTokens);

  if (!check.allowed) {
    throw new Error(check.reason || "Usage limit exceeded");
  }

  return fn();
}

/**
 * Create a usage-tracking wrapper for Claude API calls
 */
export function createUsageTracker(context: UsageContext) {
  return {
    async track(inputTokens: number, outputTokens: number, model?: string) {
      return trackApiUsage(context, inputTokens, outputTokens, model);
    },

    async checkAndTrack(
      inputTokens: number,
      outputTokens: number,
      model?: string
    ) {
      // First check if we're within limits
      const check = await canMakeApiCall(
        context.organizationId,
        inputTokens + outputTokens
      );

      if (!check.allowed) {
        throw new Error(check.reason || "Usage limit exceeded");
      }

      // Track the usage
      return this.track(inputTokens, outputTokens, model);
    },
  };
}
