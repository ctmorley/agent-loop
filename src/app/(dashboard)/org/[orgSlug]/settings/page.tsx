import { requireOrgManager } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { OrgSettingsForm } from "@/components/org/org-settings-form";
import { DangerZone } from "@/components/org/danger-zone";

interface Props {
  params: Promise<{ orgSlug: string }>;
}

export default async function OrgSettingsPage({ params }: Props) {
  const { orgSlug } = await params;
  await requireOrgManager(orgSlug);

  const organization = await db.organization.findUnique({
    where: { slug: orgSlug },
    include: {
      subscription: true,
    },
  });

  if (!organization) {
    return <div>Organization not found</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          Organization Settings
        </h2>
        <p className="text-muted-foreground">
          Manage settings for {organization.name}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>
            Update your organization&apos;s basic information
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrgSettingsForm
            orgId={organization.id}
            defaultValues={{
              name: organization.name,
              slug: organization.slug,
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subscription</CardTitle>
          <CardDescription>
            Your current plan and usage
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center p-4 border rounded-lg">
              <div>
                <p className="font-medium">
                  {organization.subscription?.plan || "FREE"} Plan
                </p>
                <p className="text-sm text-muted-foreground">
                  {organization.subscription?.includedTokens
                    ? `${(organization.subscription.includedTokens / 1000).toFixed(0)}k tokens included`
                    : "50k tokens included"}
                </p>
              </div>
              <div className="text-right">
                <p className="font-medium">
                  {((organization.subscription?.usedTokens || 0) / 1000).toFixed(0)}k used
                </p>
                <p className="text-sm text-muted-foreground">this billing period</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Upgrade your plan to get more tokens and features. Contact support
              for enterprise plans.
            </p>
          </div>
        </CardContent>
      </Card>

      <DangerZone orgId={organization.id} orgSlug={orgSlug} />
    </div>
  );
}
