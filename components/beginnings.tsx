"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { BookOpen, Camera, CircleHelp } from "lucide-react";
import { handPhotos } from "@/lib/handed-photos";

/**
 * Three small ways to begin, under the post form until something is posted.
 * Two put the first words in the box; the photo one opens the photo picker
 * and goes on in the composer.
 */
export function Beginnings({ onBegin }: { onBegin: (words: string) => void }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-2.5 pr-1" role="group" aria-label="Ways to begin">
      <Row icon={<BookOpen />} title="I’m reading…" text="One line is enough" onClick={() => onBegin("I’m reading ")} />
      <Row icon={<Camera />} title="A photo from today" text="No words needed" onClick={() => picker.current?.click()} />
      <Row icon={<CircleHelp />} title="Does anyone know…" text="Questions are easy to answer" onClick={() => onBegin("Does anyone know ")} />
      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Pick photos"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length === 0) return;
          handPhotos(files);
          router.push("/compose");
        }}
      />
    </div>
  );
}

function Row({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center gap-3 border-t py-3 text-left">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-tile text-highlight [&_svg]:size-[19px] [&_svg]:stroke-[1.6]">{icon}</span>
      <span>
        <span className="block font-serif text-[18px] leading-tight group-hover:text-highlight">{title}</span>
        <span className="mt-0.5 block text-[13.5px] text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}
