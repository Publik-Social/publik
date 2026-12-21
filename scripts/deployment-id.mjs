// Names this build, before `next build` runs. next.config.ts reads it, at
// build and again at `next start`, as Next's deploymentId: a page left open
// from an older build then reloads itself on its next click, instead of
// failing with "Failed to find Server Action". The git commit when the host
// gives one (Render does), else the build's own time and a random tail.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const commit = process.env.RENDER_GIT_COMMIT || process.env.SOURCE_COMMIT || "";
const id = commit ? commit.slice(0, 12) : `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
writeFileSync(new URL("../.deployment-id", import.meta.url), id + "\n");
console.log(`deployment id: ${id}`);
