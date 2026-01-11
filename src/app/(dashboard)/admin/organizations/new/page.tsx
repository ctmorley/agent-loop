import { requireAppAdmin } from "@/lib/auth-guards";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CreateOrgForm } from "@/components/admin/create-org-form";

export default async function CreateOrganizationPage() {
  await requireAppAdmin();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Create Organization</h2>
        <p className="text-muted-foreground">
          Create a new organization on the platform
        </p>
      </div>

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>New Organization</CardTitle>
          <CardDescription>
            Enter the details for the new organization
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateOrgForm />
        </CardContent>
      </Card>
    </div>
  );
}
