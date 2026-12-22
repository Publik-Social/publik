"use client";

import { useRouter } from "next/navigation";
import { ShowForm } from "@/components/show-form";

/** Once the show is named, her page opens where the first episode will be. */
export function NewShow({ author }: { author: string }) {
  const router = useRouter();
  return <ShowForm show={null} author={author} brief submitLabel="Save and turn on" onSaved={() => router.push("/?kind=episode&pane=own")} />;
}
