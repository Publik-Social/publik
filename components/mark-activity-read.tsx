"use client";

import { useEffect } from "react";
import { markActivityReadAction } from "@/app/actions";

/** Fires once after the Activity page mounts: seen means read. */
export function MarkActivityRead({ when }: { when: boolean }) {
  useEffect(() => {
    if (when) void markActivityReadAction();
  }, [when]);
  return null;
}
