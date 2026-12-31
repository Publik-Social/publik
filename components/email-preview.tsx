"use client";

import { useEffect, useRef, useState } from "react";

const WIDTHS = { computer: 720, phone: 390 };

/** An email in a frame of its own, as a computer or phone shows it. No script in it can run. */
export function EmailPreview({ html, height = 620 }: { html: string | null; height?: number }) {
  const [on, setOn] = useState<keyof typeof WIDTHS>("computer");
  const [dark, setDark] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const seen = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width));
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  const width = WIDTHS[on];
  const scale = room ? Math.min(1, room / width) : 1;
  // show the light or dark version whatever this computer is set to
  const shown = html?.replace(/\(prefers-color-scheme:\s*dark\)/g, dark ? "all" : "not all").replace(/content="light dark"/g, `content="${dark ? "dark" : "light"}"`).replace("color-scheme:light dark", `color-scheme:${dark ? "dark" : "light"}`);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Two label="Shown on" value={on} options={[["computer", "Computer"], ["phone", "Phone"]]} onChange={(v) => setOn(v as keyof typeof WIDTHS)} />
        <Two label="Light or dark" value={dark ? "dark" : "light"} options={[["light", "Light"], ["dark", "Dark"]]} onChange={(v) => setDark(v === "dark")} />
      </div>
      <div ref={box} className="flex justify-center overflow-hidden rounded-(--r-media) border bg-muted" style={{ height }}>
        {shown != null && room > 0 && (
          <div style={{ width: width * scale, height }} className="shrink-0 overflow-hidden">
            <iframe
              title="How the email looks"
              sandbox="allow-same-origin"
              srcDoc={shown}
              className="origin-top-left border-0 bg-white"
              style={{ width, height: height / scale, transform: `scale(${scale})` }}
              onLoad={(e) => e.currentTarget.contentDocument?.addEventListener("click", (c) => c.preventDefault())}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function Two({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <span role="group" aria-label={label} className="flex gap-0.5 rounded-lg bg-muted p-1">
      {options.map(([v, name]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`h-8 rounded-md px-3 text-[13.5px] font-medium transition-colors ${value === v ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
        >
          {name}
        </button>
      ))}
    </span>
  );
}
