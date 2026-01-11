import { PageHeaderSkeleton, StoryListSkeleton } from "@/components/skeletons";

export default function StoriesLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <StoryListSkeleton count={5} />
    </div>
  );
}
