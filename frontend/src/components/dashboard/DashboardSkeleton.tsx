import { SkeletonCards, SkeletonTable } from '../common/Skeleton';

export default function DashboardSkeleton() {
  return (
    <div className="sf-page">
      <div className="sf-skeleton-line" style={{ width: 260, height: 32 }} />
      <SkeletonCards cards={3} />
      <SkeletonTable rows={5} />
    </div>
  );
}
