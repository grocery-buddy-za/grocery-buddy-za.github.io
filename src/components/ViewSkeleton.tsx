export function ViewSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading view"
      className="space-y-4 animate-pulse"
    >
      <div className="rounded-3xl bg-white dark:bg-zinc-900 p-5 sm:p-7 space-y-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none">
        <div className="h-4 w-40 rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-8 w-3/4 max-w-md rounded-lg bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-12 w-full rounded-2xl bg-zinc-100 dark:bg-zinc-800/70" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="h-24 rounded-2xl bg-zinc-100 dark:bg-zinc-800/70" />
          <div className="h-24 rounded-2xl bg-zinc-100 dark:bg-zinc-800/70" />
          <div className="hidden sm:block h-24 rounded-2xl bg-zinc-100 dark:bg-zinc-800/70" />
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
      className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 animate-pulse"
    >
      {Array.from({length: 10}).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-zinc-900 p-3 space-y-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none"
        >
          <div className="h-32 sm:h-36 w-full rounded-xl bg-zinc-100 dark:bg-zinc-800/80" />
          <div className="h-3.5 w-20 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-5 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-3.5 w-full rounded bg-zinc-100 dark:bg-zinc-800/70" />
          <div className="h-10 w-full rounded-xl bg-zinc-100 dark:bg-zinc-800/80" />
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
      className="grid grid-cols-1 gap-3 sm:grid-cols-3 animate-pulse"
    >
      {Array.from({length: 3}).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-4 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-5 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
          <div className="h-4 w-4/5 rounded bg-zinc-200/80 dark:bg-zinc-800/70" />
          <div className="h-10 w-full rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
        </div>
      ))}
    </div>
  );
}
