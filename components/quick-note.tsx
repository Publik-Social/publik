"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createPostAction } from "@/app/actions";

/** One-keystroke publishing: a quick note from the home page (full composer for photos/articles). */
export function QuickNote() {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      action={createPostAction}
      onSubmit={() => {
        if (formRef.current) {
          const area = formRef.current.elements.namedItem("body") as HTMLTextAreaElement;
          // let the action read the value first, then clear after submit
          setTimeout(() => {
            area.value = "";
          }, 50);
        }
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="kind" value="note" />
      <input type="hidden" name="media" defaultValue="[]" />
      <Textarea
        name="body"
        rows={2}
        required
        placeholder="Write a note… (photos and articles → Composer)"
        className="min-h-0 resize-none border-0 bg-transparent px-2 py-1 focus-visible:ring-0"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            formRef.current?.requestSubmit();
          }
        }}
      />
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">⌘↵ publishes</span>
        <Button type="submit" size="sm" className="h-8 px-4">
          Publish
        </Button>
      </div>
    </form>
  );
}
