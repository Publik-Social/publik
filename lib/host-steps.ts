/**
 * What a hosted copy tells its host when it asks about the plan
 * (lib/community.ts): whether it's set up, and whether anything has been
 * posted. The host uses it to pick the right email, so nobody who has started
 * is told to get started. Two yes-or-no answers and nothing else: no numbers,
 * no dates, nothing about what was posted or who reads it.
 */
import { db } from "@/db/client";
import { needsSetup } from "@/lib/setup";

export function hostSteps(): string {
  return JSON.stringify({ setup: !needsSetup(), posted: posted() });
}

/** Imported posts count too: the page isn't empty. Drafts don't. */
const posted = () => db.prepare("SELECT 1 FROM posts WHERE published_at IS NOT NULL LIMIT 1").get() !== undefined;
