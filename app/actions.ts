"use server";

import { hideFirstSteps, startFirstSteps } from "@/lib/first-steps";
import { deleteArchived, publishArchived } from "@/lib/archive";
import { randomUUID } from "node:crypto";
import { myGroup } from "@/lib/joined-groups";
import { parseStoryStyle } from "@/lib/story-style";
import { Add, Object as APObject, PUBLIC_COLLECTION, Remove, Update } from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { config } from "@/lib/config";
import { checkOwnLink, type LinkState } from "@/lib/verified-links";
import { markInboxRead } from "@/lib/social";
import { markActivityRead } from "@/lib/activity";
import { likePost, unlikePost } from "@/lib/likes";
import { boostPost, unboostPost } from "@/lib/boosts";
import { editPost } from "@/lib/edit";
import { prepareReply } from "@/lib/reply";
import {
  getStarterPack,
  getMyPack,
  fetchRemotePack,
  normalizeHandle,
  freshSlug,
  saveMyPack,
  deleteMyPack,
} from "@/lib/starter-packs";
import { followHandle, lookupTarget, unfollowHandle } from "@/lib/follow";
import { followBlog, unfollowBlog } from "@/lib/blogs";
import { listPinned, pinPost, unpinPost, type PinError } from "@/lib/pins";
import { publishPost } from "@/lib/publish";
import { makeOwnCard } from "@/lib/link-cards";
import { ownQuote, startQuote } from "@/lib/quotes";
import { askToQuote } from "@/lib/quote-exchange";
import { deliver, deliverUpdate, sendDelete } from "@/lib/deliver";
import { hasPicks, startNewsletter } from "@/lib/picks";
import { renewPostId } from "@/lib/renew";
import { parseAudience, setAudience, type Audience } from "@/lib/audience";
import { createEpisode, getShow, setPodcastOn, keepReply, markAnswered, markQuestion, saveShow, setShowEmail, type EpisodeInput, type ShowError, type ShowInput } from "@/lib/podcast";
import { formatTime } from "@/lib/time-code";
import { getPost, deletePostRows, wasSent, type NewMediaRef } from "@/lib/posts";
import { FIELDS_MAX, getProfile } from "@/lib/profile";
import { db } from "@/db/client";
import { signIn, signOut, isAuthed, knownDevice, startSession, changePassword, safeNext } from "@/lib/auth";
import { canSuggest, setSuggestMe } from "@/lib/suggest";
import { completeSetup, followOnSetup, PASSWORD_MIN } from "@/lib/setup";
import { originFromHeaders } from "@/lib/request-origin";
import { clearFailedLogins, clientIp, loginBlocked, recordFailedLogin } from "@/lib/login-limit";
import { federation, followReplyDeps, deliverDirect } from "@/federation";
import {
  acceptDirect,
  deleteDirectRequest,
  getDirectSent,
  markConversationRead,
  prepareDirectTo,
  type DirectPhoto,
} from "@/lib/direct";
import { removeConversation, removeDirect, type DeleteDirectResult } from "@/lib/direct-delete";
import { followPack } from "@/lib/follow-pack";
import { savePreference, type PreferenceKey } from "@/lib/preferences";
import { safeUrl } from "@/lib/people-href";
import { editProfile } from "@/lib/profile-edit";
import { decideFollowRequest } from "@/lib/follow-requests";
import { setFound, type Found } from "@/lib/found";
import { nothingPosted, rememberFirstAudience } from "@/lib/first-post";
import { parseEssayAudience, parseVisibility, type EssayAudience, type Visibility } from "@/lib/privacy";
import { blockActor, muteActor, unmuteActor, type Who } from "@/lib/muted";
import { createArticleDraft, getArticle, updateArticle, type ArticleError } from "@/lib/articles";
import { clearSchedule, parsePublishAt, publishWithEmail, scheduleFor, setSchedule } from "@/lib/schedule";
import { cancelMailing, moveMailing, retryMailing, UNDO_MS } from "@/lib/email/mailings";
import { featureStates, type Feature } from "@/lib/features";
import { setGroupsOn } from "@/lib/groups";
import { hasCommunity } from "@/lib/community";
import { saveSupportSettings, supportOffered, supportSettings } from "@/lib/support/config";
import { cleanServer, cleanSite, forgetPlausible, plausibleAccount, savePlausible, setPlausibleOn, tryPlausible, type Told } from "@/lib/plausible";
import { cleanEmail } from "@/lib/email/address";
import { isPaused } from "@/lib/paused";
import { emailConnected, emailOnServer, forgetEmailKey, saveEmailKey, saveWebhookSecret, setEmailOn, setReplyTo } from "@/lib/email/config";
import { testLetter } from "@/lib/email/letter";
import { sendWith } from "@/lib/email/lettermint";
import { mayLookUp } from "@/lib/visitor-limit";
import { confirmReader, leave, removeReader, requestSignup, undoList } from "@/lib/email/readers";

/** Sessions gate every write. Actions redirect to /login when not signed in. */
async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

export async function loginAction(formData: FormData) {
  const ip = clientIp(await headers());
  // blocked addresses are not even checked, so a right guess during the wait proves nothing
  const device = await knownDevice();
  if (loginBlocked(ip, device)) redirect("/login?error=wait");
  // counted before it is checked, so tries sent all at once can't slip past the limit
  recordFailedLogin(ip, device);
  const ok = await signIn(String(formData.get("password") ?? ""));
  const next = safeNext(String(formData.get("next") ?? ""));
  if (!ok) redirect(`/login?error=1${next ? `&next=${encodeURIComponent(next)}` : ""}`);
  clearFailedLogins(ip, device);
  redirect(isPaused() ? "/paused" : (next ?? "/"));
}

/** First-run setup (/setup): name, handle and password, then straight in. */
export async function setupAction(formData: FormData) {
  const h = await headers();
  const ip = clientIp(h);
  if (loginBlocked(ip)) redirect("/setup?error=wait");
  const field = (key: string) => String(formData.get(key) ?? "");
  const error = completeSetup({
    name: field("name"),
    handle: field("handle"),
    password: field("password"),
    code: field("code"),
    origin: originFromHeaders(h),
  });
  if (error === "taken") redirect("/login");
  if (error) {
    // a wrong setup code counts like a wrong password
    if (error === "code") recordFailedLogin(ip);
    const keep = new URLSearchParams({ error, name: field("name"), handle: field("handle") });
    redirect(`/setup?${keep}`);
  }
  if (field("suggest") === "1" && canSuggest()) setSuggestMe(true);
  startFirstSteps();
  await startSession();
  // hosted copies start out following a few accounts (FOLLOW_ON_SETUP); after the redirect, so setup stays quick
  after(followOnSetup);
  // a download may have brought her photo along
  redirect(getProfile().avatarUrl ? "/" : "/welcome");
}

/** "Hide" on Start here, in the feed. */
export async function hideFirstStepsAction() {
  await gate();
  hideFirstSteps();
  revalidatePath("/");
}

/** The screen after setup (/welcome): her photo, and nothing else changes. */
export async function firstPhotoAction(formData: FormData) {
  await gate();
  const { name, tagline, bio, fields } = getProfile();
  const refused = await editProfile({ name, tagline, bio, links: fields, avatar: String(formData.get("avatar_id") ?? "").trim() || undefined });
  if (refused) redirect("/welcome?error=photo");
  revalidatePath("/", "layout");
  redirect("/");
}

/** Settings > Password: a wrong current password counts like a failed sign-in. */
export async function changePasswordAction(formData: FormData) {
  await gate();
  const ip = clientIp(await headers());
  const device = await knownDevice();
  if (loginBlocked(ip, device)) redirect("/settings/account?password=wait#password");
  const field = (key: string) => String(formData.get(key) ?? "");
  const result = await changePassword(field("current"), field("next"), field("confirm"), PASSWORD_MIN);
  if (result === "wrong") recordFailedLogin(ip, device);
  redirect(`/settings/account?password=${result ?? "changed"}#password`);
}

export async function logoutAction() {
  await signOut();
  redirect("/login");
}

/**
 * Save the profile from /settings: display name, bio, avatar (an already-
 * uploaded media id — the form compresses and stages it via /api/media like
 * the composer). Then an Update(Person) to followers, so remote servers
 * refresh their copy of her; a failed delivery logs and moves on (no retry
 * UI — the next profile edit re-sends everything).
 */
export async function updateProfileAction(formData: FormData) {
  await gate();
  const text = (key: string) => String(formData.get(key) ?? "");
  // new picture: "" means no change
  const picture = (key: "avatar" | "header") => (text(`${key}_remove`) === "1" ? null : text(`${key}_id`).trim() || undefined);
  const refused = await editProfile({
    name: text("name"),
    tagline: text("tagline"),
    bio: text("bio"),
    avatar: picture("avatar"),
    header: picture("header"),
    links: Array.from({ length: FIELDS_MAX }, (_, i) => ({ name: text(`field_name_${i}`), value: text(`field_value_${i}`) })),
  });
  if (refused) redirect(`/settings/page?error=${refused}`);
  revalidatePath("/");
  revalidatePath("/settings", "layout");
  redirect("/settings/page?saved=1");
}

/** Settings > Edit your page: does this site of hers link back? Only links she has saved are looked at. */
export async function checkLinkAction(value: string): Promise<LinkState | null> {
  await gate();
  return getProfile().fields.some((f) => f.value === value) ? checkOwnLink(value) : null;
}

/**
 * One switch or choice on Settings > Privacy and reading, saved as soon as
 * it changes. Only the setting named is touched.
 */
export async function savePreferenceAction(key: PreferenceKey, value: string | boolean | string[]): Promise<{ ok: boolean }> {
  await gate();
  if (!(await savePreference(key, value))) return { ok: false };
  if (key === "locked") revalidatePath("/activity");
  revalidatePath("/");
  return { ok: true };
}

/** The card in her feed: may search engines and AI assistants show what she posts for everyone? */
export async function saveFoundAction({ search, ai }: Found): Promise<void> {
  await gate();
  setFound({ search, ai });
  revalidatePath("/");
}

/** Settings > Features: on her page or not. Starting one the first time is a form of its own. */
export async function setFeatureAction(feature: Feature, on: boolean): Promise<{ ok: boolean }> {
  await gate();
  const state = featureStates()[feature];
  // not set up yet: there is nothing to turn on
  if (state === undefined || state === "none") return { ok: false };
  if (feature === "podcast") setPodcastOn(on === true);
  else if (feature === "groups") setGroupsOn(on === true);
  else if (feature === "email") setEmailOn(on === true);
  else if (feature === "plausible") setPlausibleOn(on === true);
  else {
    if (on === true && (!supportOffered() || !hasCommunity() || !emailConnected())) return { ok: false };
    saveSupportSettings({ ...supportSettings(), on: on === true });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Accept or decline a waiting follow request (Activity → Follow requests). */
export async function answerFollowRequestAction(formData: FormData) {
  await gate();
  const actor = String(formData.get("actor") ?? "");
  const choice = String(formData.get("decision") ?? "");
  const decision = choice === "accept" || choice === "accept-follow" ? "accept" : "reject";
  let answered = false;
  try {
    answered = await decideFollowRequest(actor, decision, followReplyDeps());
  } catch (error) {
    console.error("[follow-requests] answer failed:", error);
    redirect("/activity?error=request");
  }
  // "Accept and follow back": they are a reader now either way; a failed follow shows as a Follow back button
  if (answered && choice === "accept-follow") {
    const r = await followHandle(actor);
    if (!r.ok) console.error("[follow-requests] follow back failed:", r.error, r.detail ?? "");
  }
  revalidatePath("/activity");
  revalidatePath("/");
}

function parseMedia(formData: FormData): NewMediaRef[] {
  const size = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v < 20000 ? v : undefined);
  try {
    const parsed = JSON.parse(String(formData.get("media") ?? "[]"));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m) => typeof m?.id === "string")
      .map((m) => ({
        id: m.id as string,
        alt_text: typeof m.alt_text === "string" ? m.alt_text : undefined,
        width: size(m.width),
        height: size(m.height),
      }));
  } catch {
    return [];
  }
}

export async function createPostAction(formData: FormData) {
  await gate();
  const kind = String(formData.get("kind") ?? "note") as "note" | "photo" | "article" | "video" | "story";
  // what she passes on goes last, as a link: here it becomes a card, and other apps make their own
  const share = safeUrl(String(formData.get("share") ?? "").trim());
  const body = [String(formData.get("body") ?? "").trim(), share].filter(Boolean).join("\n\n");
  const title = String(formData.get("title") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  const media = parseMedia(formData);
  const visibility = parseVisibility(formData.get("visibility"));

  if (body.length === 0 && media.length === 0 && title.length === 0) redirect("/compose");

  // the phone's feed doesn't show her own posts, so the form there says it went out
  const done = formData.get("from") === "feed" ? "/?posted=1" : "/";
  // sent again because the first answer never reached her: it's out already.
  // Nothing may be awaited from here until it's saved, or two could slip through.
  const sentKey = String(formData.get("once") ?? "").slice(0, 64) || null;
  if (sentKey && wasSent(sentKey)) {
    revalidatePath("/");
    redirect(done);
  }

  const storyStyle = kind === "story" ? parseStoryStyle(formData.get("story_style")) : null;

  const language = String(formData.get("language") ?? "") || null;
  // "Post to": a group she runs or joined (only those count, whatever the form says)
  const toGroup = myGroup(String(formData.get("to_group") ?? ""));
  if (formData.get("remember") === "1") rememberFirstAudience(visibility);
  // answered with this post, so before it goes out
  const yes = (name: string) => (formData.has(name) ? formData.get(name) === "1" : undefined);
  setFound({ search: yes("found_search"), ai: yes("found_ai") });
  const first = kind !== "story" && !toGroup && nothingPosted();
  const quote = kind === "note" ? safeUrl(formData.get("quote")) : null;
  const { id } = await publishPost({ kind, body, title, url, media, visibility, storyStyle, language, toGroup, sentKey });
  const quotes = quote !== null && startQuote(id, quote);
  // a question to her listeners: the replies can be kept for a later episode
  if (kind === "note" && formData.get("asking") === "1") markQuestion(id);
  const goOut = async () => {
    // their server first; then it goes out, with their yes if it came quickly
    if (quotes) await askToQuote(id);
    await deliver(id);
    const page = quotes ? ownQuote(id)?.url : null;
    if (page) await makeOwnCard(page);
  };
  // To her followers it only joins a queue. A quote and a group wait for
  // someone else's server, up to several seconds: she doesn't have to.
  if (quotes || toGroup) after(goOut);
  else if (kind !== "story") await goOut();
  revalidatePath("/");
  // her first one: to her page, where it stands, with one thing to do next (components/first-post-card)
  if (first) redirect(`/?pane=own&first=${id}`);
  redirect(done);
}

/* ---- the podcast (lib/podcast) ---- */

export async function saveShowAction(input: ShowInput): Promise<{ error: ShowError | null }> {
  await gate();
  const error = saveShow(input);
  if (!error) revalidatePath("/podcast", "layout");
  return { error };
}

/** The address Spotify and Apple check, shown in the feed until she clears it. */
export async function showEmailAction(formData: FormData) {
  await gate();
  const ok = setShowEmail(formData.get("do") === "clear" ? "" : String(formData.get("email") ?? ""));
  redirect(`/manage/podcast${ok ? "" : "?error=email"}#listing`);
}

/**
 * Publish an episode. `answered`: kept replies she answers in it, and from
 * when. Each of those people gets a reply saying where to listen.
 */
export async function createEpisodeAction(
  input: EpisodeInput & { answered: { uri: string; at: number | null }[] },
): Promise<{ href: string } | { error: string }> {
  await gate();
  if (!getShow()) return { error: "Name your podcast first." };
  const made = createEpisode({ ...input, visibility: parseVisibility(input.visibility) ?? "private" });
  if ("error" in made) return made;
  const answered = input.answered.filter((a) => markAnswered(a.uri, made.id, a.at));
  await deliver(made.id);
  after(async () => {
    for (const { uri, at } of answered) {
      const link = `${config.origin.replace(/\/$/, "")}/podcast/${made.number}`;
      const text = at == null ? `I answer you in episode ${made.number}: ${link}` : `I answer you in episode ${made.number}, from ${formatTime(at)}: ${link}?t=${at}`;
      const reply = await prepareReply(uri, text, undefined, parseVisibility(input.visibility));
      if (reply.ok) await deliver(reply.postId);
      else console.error("[podcast] couldn't tell someone they were answered:", reply.error);
    }
  });
  revalidatePath("/");
  revalidatePath("/podcast", "layout");
  return { href: `/podcast/${made.number}` };
}

/** Keep a listener's reply for a later episode, or let it go again. */
export async function keepReplyAction(uri: string, keep: boolean): Promise<void> {
  await gate();
  keepReply(uri, keep);
  revalidatePath("/podcast", "layout");
}

/** Send the same Create again (retry after a failed delivery). */
export async function retryDeliveryAction(formData: FormData) {
  await gate();
  const id = String(formData.get("id") ?? "");
  await deliver(id);
  revalidatePath("/");
}

/** Delete a post everywhere it lives: rows, attached media files, and the fediverse (Delete activity). */
export async function deletePostAction(formData: FormData) {
  await gate();
  const id = String(formData.get("id") ?? "");
  const post = getPost(id);
  if (!post) redirect("/");
  await sendDelete(post);
  deletePostRows(id);
  revalidatePath("/");
  redirect("/");
}

/**
 * Delete one of her posts from the feed's ⋯ menu (a post a group passed
 * on, seen on the group's page or in her feed). Same as Delete on the
 * post itself, but stays on the page.
 */
export async function deleteOwnPostAction(id: string): Promise<{ ok: boolean }> {
  await gate();
  const post = getPost(id);
  if (!post) return { ok: false };
  await sendDelete(post);
  deletePostRows(id);
  // the group's boost of it came back into her feed: it goes too
  // (matched by the /posts/{id} tail, as her posts are everywhere: the origin can change)
  db.prepare("DELETE FROM inbox_items WHERE object_uri LIKE ?").run(`%/posts/${id}`);
  revalidatePath("/");
  return { ok: true };
}

/** Pin a post to the top of her profile, or take it down again (post ⋯ menu). */
export async function pinPostAction(id: string, pin: boolean): Promise<{ ok: true } | { ok: false; error: PinError }> {
  await gate();
  const before = listPinned().some((p) => p.id === id);
  if (pin) {
    const error = pinPost(id);
    if (error) return { ok: false, error };
  } else {
    unpinPost(id);
  }
  const now = listPinned().some((p) => p.id === id);
  if (before !== now) after(() => sendPin(id, pin));
  revalidatePath("/");
  revalidatePath("/profile");
  return { ok: true };
}

/**
 * Tell followers' servers the pins changed: Add/Remove on her featured
 * collection, as Mastodon sends. The profile Update goes with it because a
 * server that met her before pins existed doesn't know the collection's
 * address, and would ignore the Add; the Update makes it read it afresh.
 */
async function sendPin(id: string, pin: boolean) {
  try {
    const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
    const me = ctx.getActorUri(config.handle);
    const target = ctx.getFeaturedUri(config.handle);
    const audience = { tos: [PUBLIC_COLLECTION], ccs: [ctx.getFollowersUri(config.handle)] };
    const stamp = Date.now();
    const change = {
      id: new URL(`#${pin ? "pin" : "unpin"}-${id}-${stamp}`, me),
      actor: me,
      object: ctx.getObjectUri(APObject, { id }),
      target,
      ...audience,
    };
    const person = await ctx.getActor(config.handle);
    const updates = person ? [new Update({ id: new URL(`#update-profile-${stamp}`, me), actor: me, object: person, ...audience })] : [];
    for (const activity of [...updates, pin ? new Add(change) : new Remove(change)]) {
      await ctx.sendActivity({ identifier: config.handle }, "followers", activity, { preferSharedInbox: true });
    }
  } catch (error) {
    console.error("[pins] delivery failed (continuing):", error);
  }
}

/**
 * Delete one of her stories from the story player: its row and files
 * here, and a Delete to her followers' servers so the copy they keep for
 * the story row goes too. Stays on the page; the player moves on.
 */
export async function deleteStoryAction(id: string): Promise<{ ok: boolean }> {
  await gate();
  const post = getPost(id);
  if (!post || post.kind !== "story") return { ok: false };
  await sendDelete(post);
  deletePostRows(id);
  revalidatePath("/");
  revalidatePath("/profile");
  return { ok: true };
}

/** a same-site path to come back to after a form, or null */
function backTo(formData: FormData): string | null {
  const next = String(formData.get("next") ?? "");
  return next.startsWith("/") && !next.startsWith("//") ? next : null;
}

export async function followAction(formData: FormData) {
  await gate();
  const typed = String(formData.get("handle") ?? "");
  const result = await followHandle(typed);
  const next = backTo(formData);
  // a web address with no account behind it: a blog or a newsletter, followed by its feed
  if (!result.ok && !next && /^https?:/i.test(lookupTarget(typed) ?? "")) {
    const blog = await followBlog(typed);
    revalidatePath("/");
    redirect(blog.ok ? `/people?follow=blog&blog=${blog.id}` : `/people?follow=${blog.error === "silent" ? "unreachable" : "nofeed"}`);
  }
  revalidatePath("/");
  if (next) revalidatePath(next.split("?")[0]);
  if (!result.ok) {
    const reason = result.error === "invalid" || result.error === "lookup" ? result.error : "unreachable";
    // with somewhere to come back to (a starter pack), the reason goes there; else to People
    redirect(next ? `${next}${next.includes("?") ? "&" : "?"}error=${reason}` : `/people?follow=${reason}`);
  }
  redirect(next ?? "/people");
}

/**
 * Follow everyone in a starter pack she doesn't follow yet: one of the
 * picks, one of her own, or another Publik's pack opened from its link.
 */
export async function followPackAction(formData: FormData) {
  await gate();
  const source = String(formData.get("source") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const link = String(formData.get("link") ?? "");
  const pack =
    source === "pick" ? await getStarterPack(slug) : source === "mine" ? getMyPack(slug) : source === "link" ? await fetchRemotePack(link) : null;
  const back =
    source === "pick" ? `/packs/picks/${slug}` : source === "mine" ? `/packs/${slug}` : `/packs/open?link=${encodeURIComponent(link)}`;
  if (!pack) redirect("/packs?error=pack");
  const { followed, failed } = await followPack(pack);
  revalidatePath("/");
  revalidatePath(back.split("?")[0]);
  redirect(`${back}${back.includes("?") ? "&" : "?"}followed=${followed}&failed=${failed}`);
}

/** Her own pack: title, a line about it, and who's in it. */
export async function savePackAction(formData: FormData) {
  await gate();
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  const description = String(formData.get("description") ?? "").trim().slice(0, 500) || null;
  const existing = String(formData.get("slug") ?? "");
  if (!title) redirect(existing ? `/packs/${existing}/edit?error=title` : "/packs/new?error=title");
  const people: { handle: string; name: string | null; about: string | null }[] = [];
  const seen = new Set<string>();
  const add = (handle: string | null, name: string | null, about: string | null) => {
    if (!handle || seen.has(handle.toLowerCase())) return;
    seen.add(handle.toLowerCase());
    people.push({ handle, name, about });
  };
  // people she follows, ticked in the list, each with an optional line
  for (const h of formData.getAll("person")) {
    const handle = normalizeHandle(h);
    if (!handle) continue;
    const name = String(formData.get(`name:${h}`) ?? "").trim() || null;
    const about = String(formData.get(`about:${h}`) ?? "").trim().slice(0, 200) || null;
    add(handle, name, about);
  }
  // anyone else, one address per line
  let bad = 0;
  for (const line of String(formData.get("more") ?? "").split(/[\n,]+/)) {
    if (!line.trim()) continue;
    const handle = normalizeHandle(line.trim().split(/\s+/)[0]);
    if (handle) add(handle, null, null);
    else bad++;
  }
  const slug = existing && getMyPack(existing) ? existing : freshSlug(title);
  saveMyPack(slug, title, description, people.slice(0, 150));
  revalidatePath("/packs");
  revalidatePath(`/packs/${slug}`);
  redirect(`/packs/${slug}${bad ? `?skipped=${bad}` : ""}`);
}

export async function deletePackAction(formData: FormData) {
  await gate();
  deleteMyPack(String(formData.get("slug") ?? ""));
  revalidatePath("/packs");
  redirect("/packs");
}

export async function unfollowAction(formData: FormData) {
  await gate();
  await unfollowHandle(String(formData.get("actor_uri") ?? ""));
  revalidatePath("/");
  redirect("/people");
}

export async function unfollowBlogAction(id: string): Promise<{ ok: boolean }> {
  await gate();
  unfollowBlog(String(id));
  revalidatePath("/");
  return { ok: true };
}

export async function markInboxReadAction() {
  await gate();
  markInboxRead();
  revalidatePath("/inbox");
  revalidatePath("/");
}

/**
 * Write to someone privately: an answer, or the start of a conversation. It
 * goes to that person only (lib/direct, federation deliverDirect) and is
 * never one of her posts. Writing also reads that conversation.
 */
export async function sendDirectAction(
  actorUri: string,
  body: string,
  photos: DirectPhoto[] = [],
): Promise<{ ok: boolean; delivered?: boolean; error?: string }> {
  await gate();
  if (!actorUriOk(actorUri) || typeof body !== "string") return { ok: false, error: "unknown-person" };
  const prepared = prepareDirectTo(actorUri, body, directPhotos(photos));
  if (!prepared.ok) return prepared;
  const state = await deliverDirect(prepared.id);
  markConversationRead(actorUri);
  revalidatePath("/inbox");
  return { ok: true, delivered: state === "ok" };
}

/** What the browser says about the photos it uploaded, checked. */
function directPhotos(value: unknown): DirectPhoto[] {
  const size = (n: unknown) => (typeof n === "number" && Number.isInteger(n) && n > 0 && n < 20000 ? n : null);
  return (Array.isArray(value) ? value : []).map((p) => ({
    id: String(p?.id ?? ""),
    alt: typeof p?.alt === "string" ? p.alt : null,
    width: size(p?.width),
    height: size(p?.height),
  }));
}

/** Delete one message (lib/direct-delete). */
export async function deleteDirectAction(from: "me" | "them", id: string, hereOnly = false): Promise<DeleteDirectResult> {
  await gate();
  const result = await removeDirect(from === "them" ? "them" : "me", String(id), hereOnly === true);
  if (result.ok) {
    revalidatePath("/inbox");
    revalidatePath("/");
  }
  return result;
}

/** Delete a conversation (lib/direct-delete). */
export async function deleteConversationAction(actorUri: string, hereOnly = false): Promise<DeleteDirectResult> {
  await gate();
  if (!actorUriOk(actorUri)) return { ok: false };
  const result = await removeConversation(actorUri, hereOnly === true);
  if (result.ok) {
    revalidatePath("/inbox");
    revalidatePath("/");
  }
  return result;
}

/**
 * Opening a conversation in Messages reads it. Called once after mount,
 * never during render (a prefetch must not mark anything read).
 */
export async function markConversationReadAction(actorUri: string) {
  await gate();
  markConversationRead(actorUri);
}

/** What to do with a stranger's messages in Requests. Only a block is told to their server. */
export async function directRequestAction(actorUri: string, what: "accept" | "delete" | "block", who: Who = {}): Promise<{ ok: boolean }> {
  await gate();
  if (!actorUriOk(actorUri)) return { ok: false };
  if (what === "accept") acceptDirect(actorUri);
  else if (what === "delete") deleteDirectRequest(actorUri);
  else if (what === "block") await blockActor(actorUri, who);
  else return { ok: false };
  revalidatePath("/inbox");
  return { ok: true };
}

/** Try a direct message again after a failed delivery. */
export async function retryDirectAction(formData: FormData) {
  await gate();
  const id = String(formData.get("id") ?? "");
  const message = getDirectSent(id);
  if (!message || message.delivery_state !== "failed") return;
  await deliverDirect(id);
  revalidatePath("/inbox");
}

/**
 * Opening Activity reads it. Called once from the page after mount — never
 * during render (a GET or a link prefetch must not mark anything read). No
 * revalidatePath: the open page keeps its "new" highlights until you leave.
 */
export async function markActivityReadAction() {
  await gate();
  markActivityRead();
}

/**
 * Like / un-like a post in her stream. Returns the resulting state for the
 * optimistic heart — no redirect and no revalidate, so the feed keeps its
 * scroll position.
 */
export async function toggleLikeAction(objectUri: string, like: boolean): Promise<{ liked: boolean; ok: boolean }> {
  await gate();
  if (!/^https?:\/\//.test(objectUri)) return { liked: !like, ok: false };
  const result = like ? await likePost(objectUri) : await unlikePost(objectUri);
  return result.ok ? { liked: result.liked, ok: true } : { liked: !like, ok: false };
}

export async function toggleBoostAction(objectUri: string, boost: boolean): Promise<{ boosted: boolean; ok: boolean }> {
  await gate();
  if (!/^https?:\/\//.test(objectUri)) return { boosted: !boost, ok: false };
  const result = boost ? await boostPost(objectUri) : await unboostPost(objectUri);
  return result.ok ? { boosted: result.boosted, ok: true } : { boosted: !boost, ok: false };
}

export async function editPostAction(
  id: string,
  body: string,
  title?: string,
): Promise<{ ok: boolean; delivered?: boolean; error?: string }> {
  await gate();
  const result = await editPost(id, { body, title });
  if (result.ok) revalidatePath("/");
  return result;
}

/**
 * Reply to a post in her stream: stored as her note, then delivered like
 * any post (followers + the author). A failed delivery keeps the reply
 * with the usual Retry on her profile.
 */
export async function replyAction(
  objectUri: string,
  body: string,
  /** the group the reply box said it goes to */
  groupUri?: string | null,
): Promise<{ ok: boolean; delivered?: boolean; error?: string }> {
  await gate();
  if (!/^https?:\/\//.test(objectUri)) return { ok: false, error: "unknown-post" };
  const prepared = await prepareReply(objectUri, body, undefined, undefined, typeof groupUri === "string" ? groupUri : null);
  if (!prepared.ok) return prepared;
  const state = await deliver(prepared.postId);
  revalidatePath("/");
  return { ok: true, delivered: state === "ok" };
}

/* ------------------------------------------------------------------ *
 * Articles (/write). Drafts autosave; publishing sends a Create like any
 * post; changes to a published article send an Update.
 * ------------------------------------------------------------------ */

export type ArticleSave = { /** a new draft that starts as a newsletter (lib/picks) */ newsletter?: boolean;  id?: string | null; title: string; subtitle: string; html: string; coverId: string | null };
type ArticleFail = { ok: false; error: ArticleError | "published" };

/** Delete drafts for good (Manage > Essays). Anything published or planned since the page was opened stays. */
export async function deleteDraftsAction(ids: string[]): Promise<void> {
  await gate();
  if (!Array.isArray(ids)) return;
  for (const id of ids) {
    const draft = getArticle(String(id));
    if (draft && draft.published_at == null && !scheduleFor(draft.id)) deletePostRows(draft.id);
  }
  revalidatePath("/", "layout");
}

/** Put archived posts on her page (Manage > Archive), with their old dates. Nothing is sent to followers. */
export async function publishArchivedAction(ids: string[], visibility: Visibility): Promise<void> {
  await gate();
  const audience = parseVisibility(visibility);
  if (!Array.isArray(ids) || !audience) return;
  publishArchived(ids.map(String), audience);
  revalidatePath("/", "layout");
}

/**
 * Who can see posts that are out: everyone, her followers, or only her.
 * A post shown to fewer people gets a new id (lib/audience.ts), so the page
 * asking for it must not be redrawn here: it refreshes itself.
 */
export async function setAudienceAction(ids: string[], to: Audience): Promise<{ ok: boolean }> {
  await gate();
  const audience = parseAudience(to);
  if (!Array.isArray(ids) || !audience) return { ok: false };
  let ok = true;
  for (const id of ids) {
    try {
      await setAudience(String(id), audience);
    } catch (error) {
      console.error("[audience] change failed:", error);
      ok = false;
    }
  }
  return { ok };
}

export async function deleteArchivedAction(ids: string[]): Promise<void> {
  await gate();
  if (!Array.isArray(ids)) return;
  deleteArchived(ids.map(String));
  revalidatePath("/", "layout");
}

/** Create or update a draft. A published article is changed with updateArticleAction. */
export async function saveArticleDraftAction(input: ArticleSave): Promise<{ ok: true; id: string } | ArticleFail> {
  await gate();
  if (!input.id) {
    const made = createArticleDraft(input);
    if (made.ok && input.newsletter === true) startNewsletter(made.id);
    return made;
  }
  const existing = getArticle(input.id);
  if (!existing) return { ok: false, error: "not-found" };
  if (existing.published_at) return { ok: false, error: "published" };
  const r = updateArticle(input.id, input);
  return r.ok ? { ok: true, id: input.id } : r;
}

/** Save, give it an address, and deliver it. The email, if any, waits ten minutes so it can be stopped. */
export async function publishArticleAction(
  input: ArticleSave,
  audience?: EssayAudience,
  email = false,
): Promise<{ ok: true; id: string; slug: string; delivered: boolean } | ArticleFail> {
  const saved = await saveArticleDraftAction(input);
  if (!saved.ok) return saved;
  const p = publishWithEmail(saved.id, parseEssayAudience(audience), email === true ? new Date(Date.now() + UNDO_MS) : null);
  if (!p.ok) return p;
  const state = await deliver(saved.id);
  revalidatePath("/");
  revalidatePath("/write");
  return { ok: true, id: saved.id, slug: p.slug, delivered: state === "ok" };
}

/** Save the draft and give it a day and time (lib/schedule.ts publishes it). */
export async function scheduleArticleAction(
  input: ArticleSave,
  at: string,
  wanted: EssayAudience,
  email: boolean,
): Promise<{ ok: true; id: string; at: string } | { ok: false; error: ArticleFail["error"] | "bad-time" }> {
  const saved = await saveArticleDraftAction(input);
  if (!saved.ok) return saved;
  const draft = getArticle(saved.id);
  if (!draft || (!draft.content_html && !hasPicks(draft.id))) return { ok: false, error: "no-body" };
  const when = parsePublishAt(String(at));
  if (!when) return { ok: false, error: "bad-time" };
  const audience = parseEssayAudience(wanted) ?? "private";
  setSchedule(saved.id, when, audience, email === true && audience !== "private");
  revalidatePath("/write");
  return { ok: true, id: saved.id, at: when.toISOString() };
}

/** Take the day and time off: it's an ordinary draft again. */
export async function unscheduleArticleAction(id: string): Promise<void> {
  await gate();
  clearSchedule(String(id));
  revalidatePath("/write");
}

/** Stop an essay's email before it goes out, or send one that was stopped. */
export async function essayEmailAction(formData: FormData) {
  await gate();
  const id = String(formData.get("post") ?? "");
  if (formData.get("do") === "send") retryMailing(id);
  else cancelMailing(id);
  revalidatePath("/manage/email");
  const slug = getArticle(id)?.slug;
  if (slug) revalidatePath(`/a/${slug}`);
}

/** Manage > Email list: where replies go. */
export async function saveEmailSettingsAction(formData: FormData) {
  await gate();
  if (!emailConnected()) redirect("/manage/email");
  const raw = String(formData.get("reply_to") ?? "").trim();
  const address = raw ? cleanEmail(raw) : null;
  if (raw && !address) redirect("/manage/email?error=reply");
  setReplyTo(address);
  revalidatePath("/");
  redirect("/manage/email?saved=1");
}

export async function removeEmailReaderAction(formData: FormData) {
  await gate();
  removeReader(String(formData.get("id") ?? ""));
  revalidatePath("/manage/email");
}

/** Undo right after bringing a list (Manage > Email list > Import readers). */
export async function undoReaderListAction(at: string): Promise<boolean> {
  await gate();
  undoList(String(at));
  revalidatePath("/manage/email");
  return true;
}

export type ConnectResult = "ok" | "key" | "from" | "to" | "refused" | "unreachable";

/** Settings > Features > Essays by email, on her own server: kept only if a first email goes through. */
export async function connectEmailAction(formData: FormData): Promise<ConnectResult> {
  await gate();
  if (emailOnServer()) return "refused";
  const key = String(formData.get("key") ?? "").trim();
  const from = cleanEmail(String(formData.get("from") ?? ""));
  const to = cleanEmail(String(formData.get("to") ?? ""));
  if (!/^[\x21-\x7e]{8,300}$/.test(key)) return "key";
  if (!from) return "from";
  if (!to) return "to";
  const result = await sendWith(key, from, { to, key: `test:${randomUUID()}`, ...testLetter() });
  if (!result.ok) {
    console.error("[email] test not sent:", result.detail);
    return result.why === "setup" ? "key" : result.why === "later" ? "unreachable" : "refused";
  }
  const first = !emailConnected();
  saveEmailKey(key, from);
  // she came here to turn it on
  if (first) setEmailOn(true);
  revalidatePath("/", "layout");
  return "ok";
}

export async function saveWebhookSecretAction(formData: FormData): Promise<boolean> {
  await gate();
  const secret = String(formData.get("secret") ?? "").trim();
  if (emailOnServer() || !/^whsec_[\x21-\x7e]{4,200}$/.test(secret)) return false;
  saveWebhookSecret(secret);
  revalidatePath("/settings/features/email");
  return true;
}

export async function disconnectEmailAction() {
  await gate();
  if (!emailOnServer()) {
    forgetEmailKey();
    setEmailOn(false);
  }
  revalidatePath("/", "layout");
  redirect("/settings/features/email");
}

export type PlausibleResult = "site" | "server" | Told;

/** Settings > Features > Visitor numbers. Tries it with one visit first; nothing is saved when Plausible doesn't answer. */
export async function connectPlausibleAction(formData: FormData): Promise<PlausibleResult> {
  await gate();
  const site = cleanSite(String(formData.get("site") ?? ""));
  const server = cleanServer(String(formData.get("server") ?? ""));
  if (!site) return "site";
  if (!server) return "server";
  const test = await tryPlausible({ site, server }, await headers());
  if (test === "unreachable") return "unreachable";
  const first = !plausibleAccount();
  savePlausible({ site, server });
  // she came here to turn it on
  if (first) setPlausibleOn(true);
  revalidatePath("/", "layout");
  return test;
}

export async function disconnectPlausibleAction() {
  await gate();
  forgetPlausible();
  revalidatePath("/", "layout");
  redirect("/settings/features");
}

/* The three below are for visitors: no sign-in. lib/email/readers.ts limits them. */

export async function confirmEssaysAction(token: string): Promise<boolean> {
  return confirmReader(String(token));
}

export async function leaveEssaysAction(token: string): Promise<boolean> {
  return leave(String(token));
}

/**
 * Save changes to a published article and send the Update. `visibility`
 * changes who sees it. Everyone or supporters -> followers takes the public copies down
 * (Delete) and sends a new one to her followers; the id changes with it.
 */
export async function updateArticleAction(
  input: ArticleSave & { id: string },
  wanted?: EssayAudience,
): Promise<{ ok: true; id: string; slug: string | null; delivered: boolean } | ArticleFail> {
  await gate();
  const existing = getArticle(input.id);
  if (!existing?.published_at) return { ok: false, error: "not-found" };
  const audience = parseEssayAudience(wanted);
  const before = getPost(input.id);
  const r = updateArticle(input.id, input, new Date(), audience);
  if (!r.ok) return r;
  if (before && existing.visibility === "public" && audience === "private") {
    // no longer for everyone: an email that hasn't left stays home
    cancelMailing(input.id);
    const id = renewPostId(input.id);
    moveMailing(input.id, id);
    await sendDelete(before);
    // no revalidatePath: it would redraw the editor she is on, whose id is gone
    return { ok: true, id, slug: existing.slug, delivered: (await deliver(id)) === "ok" };
  }
  const delivered = await deliverUpdate(input.id);
  revalidatePath("/");
  revalidatePath(`/posts/${input.id}`);
  if (existing.slug) revalidatePath(`/a/${existing.slug}`);
  return { ok: true, id: input.id, slug: existing.slug, delivered };
}

/** Follow / unfollow from a profile page; returns the new state instead of redirecting. */
export async function toggleFollowAction(
  target: string,
  follow: boolean,
): Promise<{ ok: boolean; state: "none" | "pending" | "accepted" }> {
  await gate();
  if (follow) {
    const r = await followHandle(target);
    revalidatePath("/");
    return r.ok ? { ok: true, state: r.state === "accepted" ? "accepted" : "pending" } : { ok: false, state: "none" };
  }
  await unfollowHandle(target);
  revalidatePath("/");
  return { ok: true, state: "none" };
}

/**
 * A visitor's "Follow" in the follow box, whatever they typed: their own
 * app's follow page for her address, or the sign-up for essays by email.
 * `way` is their answer when it could be either. Open to everyone, like the
 * page.
 */
export type FollowAnswer =
  | { kind: "app"; url: string; host: string; publik: boolean }
  | { kind: "email" }
  | { kind: "either"; host: string }
  | { kind: "error"; error: "address" | "nomail" | "name" | "unreachable" | "noemail" | "wait" | "failed"; host?: string };

export async function followFromAction(typed: string, trap: string, way?: "social" | "email", path?: string): Promise<FollowAnswer> {
  // a field people never see; only bots fill it in
  if (trap) return { kind: "email" };
  if (typeof typed !== "string" || !typed.trim() || typed.length > 300) return { kind: "error", error: "address" };
  const { publikFollowUrl, readVisitor, subscribeUrl } = await import("@/lib/remote-follow");
  const { emailOn } = await import("@/lib/email/config");
  const mail = emailOn();
  const ip = clientIp(await headers());
  if (way !== "email" && !mayLookUp(ip)) return { kind: "error", error: "wait" };
  const read = way === "email" ? ({ kind: "email", host: "" } as const) : await readVisitor(typed);
  if (read.kind === "bad") return { kind: "error", error: "address" };
  if (read.kind === "name") return { kind: "error", error: "name", host: read.host };
  if (read.kind === "either" && mail && !way) return { kind: "either", host: read.host };
  if (read.kind === "email") {
    if (!mail) return { kind: "error", error: "noemail" };
    const sent = await requestSignup(typed, ip, path);
    return sent === "sent" ? { kind: "email" } : { kind: "error", error: sent === "off" ? "noemail" : sent };
  }
  const me = config.displayHandle.replace(/^@/, "");
  const address = read.kind === "social" ? read.address : typed.trim();
  const url = address ? await subscribeUrl(address, me) : publikFollowUrl(read.host, me);
  return url ? { kind: "app", url, host: read.host, publik: read.publik } : { kind: "error", error: "unreachable", host: read.host };
}

/** The people behind someone's readers / following count, for the sheet on their profile. */
export async function remotePeopleAction(actorUri: string, which: "readers" | "following") {
  if (!(await isAuthed())) return { ok: false as const, error: "unknown" as const };
  const { remotePeople } = await import("@/lib/remote-people");
  return remotePeople(String(actorUri), which === "readers" ? "readers" : "following");
}

const actorUriOk = (v: unknown): v is string => typeof v === "string" && v.length < 2000 && /^https?:\/\//.test(v);

/** Mute or block from a post's ⋯ menu (lib/muted); the feed hides them in place. */
export async function muteAction(actorUri: string, kind: "mute" | "block", who: Who = {}): Promise<{ ok: boolean }> {
  await gate();
  if (!actorUriOk(actorUri)) return { ok: false };
  if (kind === "block") await blockActor(actorUri, who);
  else muteActor(actorUri, who);
  // no revalidatePath: it would re-render the feed without their posts and take
  // away the undo line; the feed hides them itself, and the other pages are dynamic
  return { ok: true };
}

/** Unmute or unblock: from the undo line in the feed, or Settings. */
export async function unmuteAction(actorUri: string): Promise<{ ok: boolean }> {
  await gate();
  if (!actorUriOk(actorUri)) return { ok: false };
  await unmuteActor(actorUri);
  revalidatePath("/");
  revalidatePath("/activity");
  revalidatePath("/settings/account");
  return { ok: true };
}
