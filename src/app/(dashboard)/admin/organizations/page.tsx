import { requireAppAdmin } from "@/lib/auth-guards";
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
import Link from "next/link";

export default async function AdminOrganizationsPage() {
  await requireAppAdmin();

  const organizations = await db.organization.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          memberships: true,
          projects: true,
        },
      },
      subscription: {
        select: {
          plan: true,
          status: true,
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">All Organizations</h2>
          <p className="text-muted-foreground">
            Manage all organizations on the platform
          </p>
        </div>
        <Link href="/admin/organizations/new">
          <Button>Create Organization</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organizations ({organizations.length})</CardTitle>
          <CardDescription>
            All organizations registered on the platform
          </CardDescription>
        </CardHeader>
        <CardContent>
          {organizations.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">
              No organizations yet.
            </p>
          ) : (
            <div className="space-y-4">
              {organizations.map((org) => (
                <div
                  key={org.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div>
                    <Link
                      href={`/org/${org.slug}`}
                      className="font-medium hover:underline"
                    >
                      {org.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      /{org.slug} • {org._count.memberships} members •{" "}
                      {org._count.projects} projects
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <Badge variant={org.subscription?.status === "ACTIVE" ? "default" : "secondary"}>
                      {org.subscription?.plan || "FREE"}
                    </Badge>
                    <span className="text-sm text-muted-foreground">
                      {org.createdAt.toLocaleDateString()}
                    </span>
                    <Link href={`/org/${org.slug}/settings`}>
                      <Button variant="outline" size="sm">
                        Manage
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
