import { PageHeaderSkeleton, ProjectListSkeleton } from "@/components/skeletons";

export default function ProjectsLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <ProjectListSkeleton count={6} />
    </div>
  );
}
