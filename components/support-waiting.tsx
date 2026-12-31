"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Looks again a few times, less often each time, while Mollie confirms the payment. */
export function SupportWaiting() {
  const router = useRouter();
  useEffect(() => {
    const timers = [2, 5, 10, 20, 40, 80].map((s) => setTimeout(() => router.refresh(), s * 1000));
    return () => timers.forEach(clearTimeout);
  }, [router]);
  return null;
}
