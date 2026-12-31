/** Runs once when the server starts: the minute timer behind lib/clock.ts. */
const EVERY_MS = 60_000;

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as { __publikClockKey?: string; __publikClockTimer?: ReturnType<typeof setInterval> };
  if (g.__publikClockTimer) return;
  g.__publikClockKey = crypto.randomUUID();
  const run = async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/api/clock`, {
        method: "POST",
        headers: { authorization: `Bearer ${g.__publikClockKey}` },
      });
      if (!res.ok) console.error("[clock] answered", res.status);
    } catch (error) {
      console.error("[clock]", error);
    }
  };
  g.__publikClockTimer = setInterval(run, EVERY_MS);
  g.__publikClockTimer.unref?.();
}
