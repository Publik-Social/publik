/**
 * How much of something she has used: the number, and a bar when there is a
 * limit. The bar turns to the warning colour near the end; the words say it
 * too, so it never rests on colour alone.
 */
export function UsageMeter({
  label,
  used,
  limit,
  unit,
  note,
  action,
}: {
  label: string;
  used: number;
  /** null = no limit, so no bar */
  limit: number | null;
  /** "emails" */
  unit: string;
  note?: string;
  action?: React.ReactNode;
}) {
  const n = (v: number) => v.toLocaleString("en-GB");
  const share = limit ? Math.min(1, used / limit) : 0;
  const left = limit == null ? null : Math.max(0, limit - used);
  return (
    <div className="rounded-2xl border bg-card px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="mt-1 font-serif text-[34px] leading-none tracking-[-0.02em] tabular-nums">
            {n(used)}
            <span className="ml-2 font-sans text-[14px] tracking-normal text-muted-foreground">{limit == null ? unit : `of ${n(limit)} ${unit}`}</span>
          </p>
        </div>
        {action}
      </div>
      {limit != null && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          className="mt-4 h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className={`h-full rounded-full ${share >= 0.9 ? "bg-destructive" : "bg-highlight"}`} style={{ width: `${share * 100}%` }} />
        </div>
      )}
      <p className="mt-2.5 text-xs text-muted-foreground">
        {left != null && (left > 0 ? `${n(left)} left. ` : "None left. ")}
        {note}
      </p>
    </div>
  );
}
