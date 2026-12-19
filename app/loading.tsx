export default function Loading() {
  // Skeleton in the feed's own shape — the "system is doing something" state
  // the UX lead asked for (no blank flash on slow connections).
  return (
    <main className="min-h-screen" aria-busy="true" aria-label="Loading">
      <div className="app-blur-header flex h-14 items-center gap-2 border-b px-4">
        <span className="brand-mark flex size-8 items-center justify-center rounded-[10px] text-[15px] font-bold text-white">
          p
        </span>
        <span className="text-[17px] font-semibold tracking-tight">publik</span>
        <span className="ml-auto h-9 w-24 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="mx-auto flex max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
        <div className="flex gap-1.5">
          {[48, 64, 64, 56, 60].map((w, i) => (
            <span key={i} className="h-8 animate-pulse rounded-full bg-muted" style={{ width: w }} />
          ))}
        </div>
        <div className="surface divide-y">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3 px-4 py-4">
              <span className="size-[42px] shrink-0 animate-pulse rounded-full bg-muted" />
              <div className="flex flex-1 flex-col gap-2 pt-1">
                <span className="h-3 w-32 animate-pulse rounded-full bg-muted" />
                <span className="h-3 w-full animate-pulse rounded-full bg-muted" />
                <span className="h-3 w-3/4 animate-pulse rounded-full bg-muted" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
