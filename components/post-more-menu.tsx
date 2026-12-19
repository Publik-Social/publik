"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Check, ExternalLink, Link2, MoreHorizontal } from "lucide-react";

export type MenuItem = {
  label: string;
  icon: ComponentType<{ className?: string }>;
  onSelect: () => void;
  destructive?: boolean;
};

/**
 * The ⋯ menu on a post: Open original, Copy link, plus any extra items
 * (e.g. Delete on her own posts). Closes on outside click / Escape.
 */
export function PostMoreMenu({
  url,
  openOriginal = true,
  items = [],
}: {
  url: string;
  /** remote posts: offer "Open original" in a new tab */
  openOriginal?: boolean;
  items?: MenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14px] text-foreground hover:bg-muted";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
          setCopied(false);
        }}
        className="flex h-8 items-center rounded-full px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <MoreHorizontal className="size-[18px]" strokeWidth={2} />
      </button>
      {open && (
        <div
          role="menu"
          className="surface absolute right-0 top-full z-30 mt-1 min-w-48 rounded-xl p-1 shadow-lg ring-1 ring-border"
          onClick={(e) => e.stopPropagation()}
        >
          {openOriginal && (
            <a role="menuitem" href={url} target="_blank" rel="noopener noreferrer" className={item} onClick={() => setOpen(false)}>
              <ExternalLink className="size-4 text-muted-foreground" />
              Open original
            </a>
          )}
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setOpen(false), 700);
              } catch {
                window.prompt("Copy link", url);
              }
            }}
          >
            {copied ? <Check className="size-4 text-emerald-600" /> : <Link2 className="size-4 text-muted-foreground" />}
            {copied ? "Copied" : "Copy link"}
          </button>
          {items.map(({ label, icon: Icon, onSelect, destructive }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              className={`${item} ${destructive ? "text-destructive hover:bg-destructive/10" : ""}`}
              onClick={() => {
                setOpen(false);
                onSelect();
              }}
            >
              <Icon className={`size-4 ${destructive ? "" : "text-muted-foreground"}`} />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
