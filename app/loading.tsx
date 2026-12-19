export default function Loading() {
  // Skeleton in the feed's own shape — the "system is doing something" state
  // the UX lead asked for (no blank flash on slow connections).
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-5 pt-10" aria-busy="true" aria-label="Loading">
      <div className="flex items-center justify-between border-b pb-3">
        <span className="font-semibold">publik</span>
        <span className="h-4 w-40 animate-pulse bg-muted" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex gap-3 py-3">
          <span className="size-10 shrink-0 animate-pulse rounded-[9999px] bg-muted" />
          <div className="flex flex-1 flex-col gap-2">
            <span className="h-3 w-32 animate-pulse bg-muted" />
            <span className="h-3 w-full animate-pulse bg-muted" />
            <span className="h-3 w-3/4 animate-pulse bg-muted" />
          </div>
        </div>
      ))}
    </main>
  );
}
