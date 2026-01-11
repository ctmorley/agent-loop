import { requireOrgManager } from "@/lib/auth-guards";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CreateProjectForm } from "@/components/projects/create-project-form";

interface Props {
  params: Promise<{ orgSlug: string }>;
}

const templates = [
  {
    id: "blank",
    name: "Blank Project",
    description: "Start from scratch with an empty project",
    icon: "📄",
  },
  {
    id: "web-app",
    name: "Web Application",
    description: "React/Next.js web application template",
    icon: "🌐",
  },
  {
    id: "api",
    name: "REST API",
    description: "Node.js/Express API backend template",
    icon: "🔌",
  },
  {
    id: "fullstack",
    name: "Full Stack",
    description: "Complete frontend + backend template",
    icon: "🚀",
  },
  {
    id: "python",
    name: "Python App",
    description: "Python application with FastAPI",
    icon: "🐍",
  },
  {
    id: "cli",
    name: "CLI Tool",
    description: "Command-line interface application",
    icon: "⌨️",
  },
];

export default async function NewProjectPage({ params }: Props) {
  const { orgSlug } = await params;
  const { organization } = await requireOrgManager(orgSlug);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Create New Project</h2>
        <p className="text-muted-foreground">
          Start a new project in {organization?.name || "your organization"}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Project Details</CardTitle>
            <CardDescription>
              Enter the basic information for your project
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateProjectForm
              orgSlug={orgSlug}
              orgId={organization?.id || ""}
              templates={templates}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Templates</CardTitle>
            <CardDescription>
              Choose a starting point for your project
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3">
              {templates.map((template) => (
                <div
                  key={template.id}
                  className="flex items-center gap-3 p-3 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                  data-template={template.id}
                >
                  <span className="text-2xl">{template.icon}</span>
                  <div>
                    <p className="font-medium">{template.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {template.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
