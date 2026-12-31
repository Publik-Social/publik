import type { ReactNode } from "react";
import { ActorAvatar } from "@/components/actor-avatar";

/** Who is speaking: a face when there is one, a name, and a line about them. Someone without a picture is only their name. */
export function Person({ src, name, line, size = 44, className = "" }: { src?: string | null; name: ReactNode; line?: ReactNode; size?: number; className?: string }) {
  return (
    <span className={`flex items-center gap-3 font-sans tracking-normal ${className}`}>
      {src && <ActorAvatar src={src} size={size} />}
      <span className="block min-w-0">
        <span className="block text-[15px] leading-[1.35] font-medium break-words">{name}</span>
        {line && <span className="block text-[14px] leading-[1.4] break-words text-muted-foreground">{line}</span>}
      </span>
    </span>
  );
}
