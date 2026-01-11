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
import Link from "next/link";
import { Plus } from "lucide-react";

interface Props {
  params: Promise<{ orgSlug: string }>;
}

export default async function ProjectsPage({ params }: Props) {
  const { orgSlug } = await params;
  const { membership, isAppAdmin } = await requireOrgAccess(orgSlug);

  const organization = await db.organization.findUnique({
    where: { slug: orgSlug },
    include: {
      projects: {
        orderBy: { updatedAt: "desc" },
        include: {
          _count: {
            select: {
              stories: true,
            },
          },
        },
      },
    },
  });

  if (!organization) {
    return <div>Organization not found</div>;
  }

  const canCreate = isAppAdmin || membership?.role === "MANAGER";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Projects</h2>
          <p className="text-muted-foreground">
            All projects in {organization.name}
          </p>
        </div>
        {canCreate && (
          <Link href={`/org/${orgSlug}/projects/new`}>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              New Project
            </Button>
          </Link>
        )}
      </div>

      {organization.projects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground mb-4">No projects yet</p>
            {canCreate && (
              <Link href={`/org/${orgSlug}/projects/new`}>
                <Button>Create Your First Project</Button>
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {organization.projects.map((project) => (
            <Link
              key={project.id}
              href={`/org/${orgSlug}/projects/${project.id}`}
            >
              <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">{project.name}</CardTitle>
                      {project.description && (
                        <CardDescription className="mt-1">
                          {project.description.length > 100
                            ? `${project.description.slice(0, 100)}...`
                            : project.description}
                        </CardDescription>
                      )}
                    </div>
                    <Badge
                      variant={
                        project.status === "ACTIVE"
                          ? "default"
                          : project.status === "COMPLETED"
                          ? "secondary"
                          : "outline"
                      }
                    >
                      {project.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>{project._count.stories} stories</span>
                    <span>
                      Updated {project.updatedAt.toLocaleDateString()}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
