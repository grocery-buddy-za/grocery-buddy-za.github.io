export interface SkeletonProps {
  className?: string;
}

export function Skeleton({className = ''}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[var(--gb-radius-control)] bg-[var(--gb-surface-alt)] animate-pulse motion-reduce:animate-none ${className}`}
    />
  );
}

export function ViewSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading view"
      className="space-y-4 animate-pulse motion-reduce:animate-none"
    >
      <div className="rounded-[var(--gb-radius-card)] bg-[var(--gb-surface)] p-5 sm:p-6 space-y-4 shadow-[var(--gb-shadow-card)]">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-3/4 max-w-md" />
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="hidden sm:block h-24" />
        </div>
      </div>
    </div>
  );
}

export function SpecialsGridSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading weekly specials"
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 animate-pulse motion-reduce:animate-none"
    >
      {Array.from({length: 10}).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[var(--gb-radius-card)] bg-[var(--gb-surface)] p-3 space-y-2.5 shadow-[var(--gb-shadow-card)]"
        >
          <Skeleton className="h-32 sm:h-36 w-full" />
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
    </div>
  );
}

export function CompareRowSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Comparing store prices"
      className="grid grid-cols-1 gap-3 sm:grid-cols-3 animate-pulse motion-reduce:animate-none"
    >
      {Array.from({length: 3}).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[var(--gb-radius-card)] bg-[var(--gb-surface-alt)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-24 bg-[var(--gb-surface)]" />
            <Skeleton className="h-5 w-16 bg-[var(--gb-surface)]" />
          </div>
          <Skeleton className="h-4 w-4/5 bg-[var(--gb-surface)]" />
          <Skeleton className="h-11 w-full bg-[var(--gb-surface)]" />
        </div>
      ))}
    </div>
  );
}
