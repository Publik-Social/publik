import { appBody, appError, appGate, NO_STORE } from "@/lib/app-request";
import { appPerson } from "@/lib/app-feed";
import { appProfile } from "@/lib/app-json";
import { approvalSwitch, countFollowRequests } from "@/lib/follow-requests";
import { listMuted } from "@/lib/muted";
import { savePreference } from "@/lib/preferences";
import { defaultVisibility } from "@/lib/privacy";
import { getProfile } from "@/lib/profile";
import { editProfile } from "@/lib/profile-edit";
import { showSensitive } from "@/lib/sensitive";

export const runtime = "nodejs";

function settings() {
  return {
    profile: appProfile(),
    links: getProfile().fields,
    audience: defaultVisibility(),
    /** she approves new followers, and how many wait */
    locked: approvalSwitch(),
    waiting: countFollowRequests(),
    showSensitive: showSensitive(),
    muted: listMuted().map((m) => ({ person: appPerson(m.actor_uri, m.name, m.handle, m.avatar), blocked: m.kind === "block" })),
  };
}

/** GET /api/app/settings — her page and the settings the app has screens for. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  return Response.json(settings(), NO_STORE);
}

/** a new picture's id, null to remove it, anything else keeps the one there is */
const picture = (v: unknown) => (typeof v === "string" && v ? v : v === null ? null : undefined);

/**
 * POST /api/app/settings — one of
 *   {action: "profile", name, tagline, bio, links, avatar?, header?}
 *   {action: "set", key: "audience" | "locked" | "show_sensitive", value}
 * Both answer with the settings as they are now.
 */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  if (body.action === "profile") {
    // all of them, so a field left out can't empty itself
    if (typeof body.name !== "string" || typeof body.tagline !== "string" || typeof body.bio !== "string" || !Array.isArray(body.links)) {
      return appError("missing fields");
    }
    const links = body.links.map((l) => ({ name: String(l?.name ?? ""), value: String(l?.value ?? "") }));
    const refused = await editProfile({ name: body.name, tagline: body.tagline, bio: body.bio, links, avatar: picture(body.avatar), header: picture(body.header) });
    if (refused) return appError(refused === "avatar" ? "That photo can\u2019t be used. Pick it again." : "That header can\u2019t be used. Pick it again.");
    return Response.json(settings());
  }
  if (body.action === "set") {
    const ok =
      body.key === "audience"
        ? (body.value === "public" || body.value === "private") && (await savePreference("audience", body.value))
        : (body.key === "locked" || body.key === "show_sensitive") && typeof body.value === "boolean" && (await savePreference(body.key, body.value));
    return ok ? Response.json(settings()) : appError("unknown setting");
  }
  return appError("unknown action");
}
