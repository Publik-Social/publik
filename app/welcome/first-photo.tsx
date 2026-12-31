"use client";

import Link from "next/link";
import { useRef } from "react";
import { firstPhotoAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { SubmitButton } from "@/components/submit-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { AVATAR_MAX_PX, usePicture } from "@/components/use-picture";

/** Pick one, see it in the arch, keep it. */
export function FirstPhoto({ name, handle, failed }: { name: string; handle: string; failed: boolean }) {
  const photo = usePicture(null, AVATAR_MAX_PX, "avatar.jpg");
  const file = useRef<HTMLInputElement>(null);
  const picked = photo.edit.state === "staged" ? photo.edit.id : "";
  const problem = photo.error ?? (failed && !picked ? "The photo didn’t come through. Pick it again." : null);
  return (
    <form action={firstPhotoAction} className="flex flex-col gap-3">
      <input type="hidden" name="avatar_id" value={picked} />
      <span className="mx-auto mb-5">
        <ActorAvatar key={photo.src} src={photo.src} name={name} handle={handle} size={132} />
      </span>
      {problem && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{problem}</p>}
      {picked && <SubmitButton size="lg" busy="Saving…">Use this photo</SubmitButton>}
      <Button type="button" size="lg" variant={picked ? "secondary" : "default"} disabled={photo.uploading} onClick={() => file.current?.click()}>
        {photo.uploading ? "Uploading…" : picked ? "Choose another" : "Choose a photo"}
      </Button>
      {!picked && <Link href="/" className={buttonVariants({ variant: "secondary", size: "lg" })}>Skip for now</Link>}
      <input
        ref={file}
        type="file"
        accept="image/*"
        aria-label="Your photo"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void photo.pick(e.target.files?.[0]);
          e.target.value = ""; // so the same file can be picked again
        }}
      />
    </form>
  );
}
