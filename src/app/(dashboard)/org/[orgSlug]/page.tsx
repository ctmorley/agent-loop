import { requireOrgAccess } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FolderKanban, Users, Zap, Settings } from "lucide-react";
import Link from "next/link";

interface Props {
  params: Promise<{ orgSlug: string }>;
}

export default async function OrganizationPage({ params }: Props) {
  const { orgSlug } = await params;
  const { membership, isAppAdmin } = await requireOrgAccess(orgSlug);

  const organization = await db.organization.findUnique({
    where: { slug: orgSlug },
    include: {
      _count: {
        select: {
          memberships: true,
          projects: true,
        },
      },
      subscription: true,
      projects: {
        take: 5,
        orderBy: { updatedAt: "desc" },
        include: {
          _count: {
            select: { stories: true },
          },
        },
      },
      memberships: {
        take: 5,
        include: {
          user: {
            select: { id: true, name: true, email: true, image: true },
          },
        },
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
          <h2 className="text-2xl font-bold tracking-tight">
            {organization.name}
          </h2>
          <p className="text-muted-foreground">/{organization.slug}</p>
        </div>
        {canManage && (
          <Link href={`/org/${orgSlug}/settings`}>
            <Button variant="outline">
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </Button>
          </Link>
        )}
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Projects</CardTitle>
            <FolderKanban className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {organization._count.projects}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Team Members</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {organization._count.memberships}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Plan</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {organization.subscription?.plan || "FREE"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Token Usage</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {((organization.subscription?.usedTokens || 0) / 1000).toFixed(0)}k
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / {((organization.subscription?.includedTokens || 50000) / 1000).toFixed(0)}k
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Recent Projects */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Projects</CardTitle>
                <CardDescription>Recent projects in this organization</CardDescription>
              </div>
              <Link href={`/org/${orgSlug}/projects`}>
                <Button variant="outline" size="sm">
                  View All
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {organization.projects.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-muted-foreground mb-4">No projects yet</p>
                {canManage && (
                  <Link href={`/org/${orgSlug}/projects/new`}>
                    <Button>Create Project</Button>
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {organization.projects.map((project) => (
                  <Link
                    key={project.id}
                    href={`/org/${orgSlug}/projects/${project.id}`}
                    className="block"
                  >
                    <div className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800">
                      <div>
                        <p className="font-medium">{project.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {project._count.stories} stories
                        </p>
                      </div>
                      <Badge variant="secondary">{project.status}</Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Team Members */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Team</CardTitle>
                <CardDescription>Organization members</CardDescription>
              </div>
              <Link href={`/org/${orgSlug}/members`}>
                <Button variant="outline" size="sm">
                  {canManage ? "Manage" : "View All"}
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {organization.memberships.map((membership) => (
                <div
                  key={membership.id}
                  className="flex items-center justify-between p-3 border rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                      {membership.user.name?.[0]?.toUpperCase() ||
                        membership.user.email[0].toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium">
                        {membership.user.name || membership.user.email}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {membership.user.email}
                      </p>
                    </div>
                  </div>
                  <Badge variant={membership.role === "MANAGER" ? "default" : "secondary"}>
                    {membership.role}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
