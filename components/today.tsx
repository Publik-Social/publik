"use client";

import { useEffect, useState } from "react";

/** "Monday 21 December" in the reader's own time zone (the home folio, like a daily edition). */
export function Today() {
  const fmt = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    // the server can't know her time zone: fill in after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(fmt());
  }, []);
  return <span suppressHydrationWarning>{text ?? "\u00a0"}</span>;
}
