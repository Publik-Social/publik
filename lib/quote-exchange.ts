/**
 * The asking and checking of quotes with other servers (see lib/quotes).
 */
import { isActor, QuoteAuthorization, QuoteRequest } from "@fedify/vocab";
import { isPublicObject } from "@/lib/addressing";
import { bylineHolds, sameServer } from "@/lib/authorship";
import { config } from "@/lib/config";
import { deliverUpdate } from "@/lib/deliver";
import { getPost, type Post } from "@/lib/posts";
import { cardFrom, markAsked, nameAuthor, quoteOf, saveSeenQuote, stampedCard, unasked, type QuoteRow, type QuoteToCheck } from "@/lib/quotes";

/** most servers answer at once; after this long her post goes out, and the yes follows as an update */
const PATIENCE = 5_000;
const LOOK_EVERY = 250;
const ASK_AGAIN = 10 * 60_000;
const PER_PAGE = 8;

/** posts whose question is out and that haven't gone to her readers yet; on globalThis, as the inbox may be bundled apart from the page */
const held = ((globalThis as { __publikHeldQuotes?: Set<string> }).__publikHeldQuotes ??= new Set());

async function tools() {
  const { buildPostObject, federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  return { ctx, buildPostObject, documentLoader: await ctx.getDocumentLoader({ identifier: config.handle }) };
}

/**
 * Asks the quoted person's server, and waits a moment for the answer, so that
 * most quotes go out complete. A server that is slow or away doesn't keep her
 * post back: that goes out with a link, and the question goes on by itself.
 */
export async function askToQuote(postId: string): Promise<void> {
  const quote = quoteOf(postId);
  const post = getPost(postId);
  if (!post || quote?.state !== "asked") return;
  held.add(postId);
  let failed = false;
  void ask(quote, post).then((asked) => (failed = !asked));
  const answered = () => failed || quoteOf(postId)?.state !== "asked";
  for (let waited = 0; waited < PATIENCE && !answered(); waited += LOOK_EVERY) await new Promise((done) => setTimeout(done, LOOK_EVERY));
  held.delete(postId);
}

let lastRound = 0;

/** On the clock: questions that never got out, because the server was away, for a few days. */
export async function askAgain(): Promise<void> {
  if (Date.now() - lastRound < ASK_AGAIN) return;
  lastRound = Date.now();
  for (const quote of unasked()) {
    const post = getPost(quote.post_id);
    if (post && !held.has(post.id)) await ask(quote, post);
  }
}

/** Whether the question is on its way; from there the queue sees to it that it arrives. */
async function ask(quote: QuoteRow, post: Post): Promise<boolean> {
  try {
    if (!(await sendRequest(quote, post))) return false;
    markAsked(quote.post_id);
    return true;
  } catch (error) {
    console.error("[quote] couldn't ask:", error);
    return false;
  }
}

async function sendRequest(quote: QuoteRow, post: Post): Promise<boolean> {
  const { ctx, buildPostObject, documentLoader } = await tools();
  const author = await ctx.lookupObject(quote.author_uri, { documentLoader });
  if (!isActor(author) || author.id?.href !== quote.author_uri) return false;
  await ctx.sendActivity(
    { identifier: config.handle },
    author,
    new QuoteRequest({
      id: new URL(quote.request_id),
      actor: ctx.getActorUri(config.handle),
      object: new URL(quote.quoted_uri),
      // the whole post, so they see what they say yes to
      instrument: await buildPostObject(ctx, post),
      to: author.id,
    }),
  );
  return true;
}

/** Sends her post again after an answer, a taken back yes, or the end of the quoted post. */
export async function sendQuoteAgain(postId: string): Promise<void> {
  // not out yet: it goes with the answer in it
  if (held.has(postId)) return;
  await deliverUpdate(postId);
}

/** Checks quotes in her feed: the quoted post, and its writer's stamp. */
export async function checkQuotes(list: QuoteToCheck[]): Promise<void> {
  await Promise.all(
    list.slice(0, PER_PAGE).map(async (q) => {
      try {
        await check(q);
      } catch (error) {
        console.error("[quote] couldn't check:", error);
        saveSeenQuote(q, null, null);
      }
    }),
  );
}

async function check(q: QuoteToCheck): Promise<void> {
  const mine = stampedCard(q.object, q.quoted);
  if (mine) return saveSeenQuote(q, mine.author.uri, mine);
  const { ctx, documentLoader } = await tools();
  const quoted = await ctx.lookupObject(q.quoted, { documentLoader });
  const author = quoted?.attributionId?.href;
  if (!quoted?.id || !author) return saveSeenQuote(q, null, null);
  const json = JSON.stringify(await quoted.toJsonLd());
  if (!bylineHolds(json, quoted.id.href, author) || !isPublicObject(json)) return saveSeenQuote(q, author, null);
  if (author !== q.author && !(await stamped(q, quoted.id.href, author))) return saveSeenQuote(q, author, null);
  await nameAuthor(author);
  saveSeenQuote(q, author, cardFrom(quoted.id.href, author, json));
}

/** The stamp stands at the quoted person's own server, and names both posts and them. */
async function stamped(q: QuoteToCheck, quoted: string, author: string): Promise<boolean> {
  if (!q.stamp || !sameServer(q.stamp, author)) return false;
  const { ctx, documentLoader } = await tools();
  const stamp = await ctx.lookupObject(q.stamp, { documentLoader });
  return (
    stamp instanceof QuoteAuthorization &&
    stamp.id?.href === q.stamp &&
    stamp.attributionId?.href === author &&
    stamp.interactingObjectId?.href === q.object &&
    stamp.interactionTargetId?.href === quoted
  );
}
