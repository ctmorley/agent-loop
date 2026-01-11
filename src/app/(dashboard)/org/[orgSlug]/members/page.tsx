import { requireOrgAccess } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InviteMemberDialog } from "@/components/org/invite-member-dialog";
import { MemberActions } from "@/components/org/member-actions";

interface Props {
  params: Promise<{ orgSlug: string }>;
}

export default async function MembersPage({ params }: Props) {
  const { orgSlug } = await params;
  const { membership, isAppAdmin } = await requireOrgAccess(orgSlug);

  const organization = await db.organization.findUnique({
    where: { slug: orgSlug },
    include: {
      memberships: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!organization) {
    return <div>Organization not found</div>;
  }

  const canManage = isAppAdmin || membership?.role === "MANAGER";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Team Members</h2>
          <p className="text-muted-foreground">
            Manage members of {organization.name}
          </p>
        </div>
        {canManage && (
          <InviteMemberDialog orgSlug={orgSlug} orgId={organization.id} />
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Members ({organization.memberships.length})</CardTitle>
          <CardDescription>
            People with access to this organization
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {organization.memberships.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between p-4 border rounded-lg"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center text-lg font-medium">
                    {m.user.name?.[0]?.toUpperCase() ||
                      m.user.email[0].toUpperCase()}
                  </div>
                  <div>
                    <p className="font-medium">
                      {m.user.name || "Unnamed User"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {m.user.email}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <Badge
                    variant={m.role === "MANAGER" ? "default" : "secondary"}
                  >
                    {m.role}
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    Joined {m.createdAt.toLocaleDateString()}
                  </span>
                  {canManage && (
                    <MemberActions
                      membershipId={m.id}
                      currentRole={m.role}
                      orgSlug={orgSlug}
                      isCurrentUser={m.userId === membership?.userId}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
