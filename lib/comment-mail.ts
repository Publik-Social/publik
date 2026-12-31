/**
 * The emails around comments and sentences sent to a friend (lib/comments).
 * Whoever gets one may never have heard of her or of Publik: it says first
 * what it is and who it's from.
 */
import type { ArticleRow } from "@/lib/articles";
import { siteHost, siteOrigin } from "@/lib/email/config";
import { C, esc, noteLetter, type Note } from "@/lib/email/letter";
import { sendOne } from "@/lib/email/lettermint";
import { countSent, leftThisMonth } from "@/lib/email/usage";
import { getProfile } from "@/lib/profile";

async function send(to: string, key: string, note: Note, replyTo?: string): Promise<boolean> {
  // the month's emails are for her essays first
  if ((leftThisMonth() ?? 1) <= 0) return false;
  const result = await sendOne({ to, key, replyTo, ...noteLetter(note) });
  if (result.ok) countSent(1);
  else console.error("[email] about a comment, not sent:", result.detail);
  return result.ok || result.why === "conflict";
}

/** Her face, for the letters that are her own words. */
const herFace = () => {
  const own = getProfile().avatarUrl?.match(/^\/api\/media\/[A-Za-z0-9_-]+$/)?.[0];
  return own ? `${siteOrigin()}${own}/email?cut=face` : null;
};
const inQuotes = (words: string) => `“${words}”`;

/** "Post it": what they wrote stays here until they press the button. */
export const commentMail = (to: string, secret: string, article: ArticleRow, said: { quote: string; words: string }) =>
  send(to, `comment:${secret}`, {
    subject: `Post your comment on “${article.title}”`,
    kicker: "Your comment",
    title: "Is this from you?",
    paragraphs: [`You wrote this about ${getProfile().name}’s essay “${article.title}”. Press the button to post it.`],
    quotes: [{ by: said.quote ? inQuotes(said.quote) : "Your comment", text: said.words }],
    button: { label: "Post my comment", url: `${siteOrigin()}/email/comment/${secret}` },
    small: "Your address isn’t shown to anyone but the writer, and you’re not signed up for anything. If you didn’t write this, ignore this email.",
  });

const stop = (address: string, what: string) => {
  const url = `${siteOrigin()}/email/no-more/${address}`;
  return { foot: `${esc(what)} <a href="${esc(url)}" style="color:${C.muted};text-decoration:underline;">Don’t send me more of these</a>.`, footText: `${what}\nNo more of these: ${url}` };
};

/** Her answer, to the person who commented. */
export const answerMail = (to: string, article: ArticleRow, said: { id: string; words: string; answer: string }, address: string) => {
  const name = getProfile().name;
  return send(to, `answer:${said.id}`, {
    subject: `${name} answered your comment`,
    person: { face: herFace(), name: `${name} answered your comment`, line: `On ${article.title}` },
    title: said.answer,
    said: true,
    paragraphs: [],
    quotes: [{ by: "You wrote", text: said.words }],
    button: { label: "See it beside the essay", url: `${siteOrigin()}/a/${article.slug}#c-${said.id}` },
    ...stop(address, `You get this because you commented on an essay at ${siteHost()}.`),
  });
};

/** To the sender: nothing leaves in their name until they press this. */
export const sendLineMail = (to: string, secret: string, article: ArticleRow, friend: string, words: string) =>
  send(to, `line:${secret}`, {
    subject: `Send “${article.title}” to your friend`,
    kicker: "Send to a friend",
    title: "One press, and it’s on its way.",
    paragraphs: [`You’re sending ${getProfile().name}’s essay “${article.title}” to ${friend}. Their answer comes straight to you.`],
    ...(words && { quotes: [{ by: "You wrote", text: words }] }),
    button: { label: "Send it", url: `${siteOrigin()}/email/send/${secret}` },
    small: "Your friend isn’t put on any list. If this wasn’t you, ignore this email and nothing is sent.",
  });

/** The letter to the friend. Answers go to whoever sent it. */
export function friendMail(to: string, article: ArticleRow, said: { id: string; href: string; from: string; name: string; words: string; quote: string }, address: string) {
  const writer = getProfile().name;
  const origin = siteOrigin();
  return send(
    to,
    `friend:${said.id}`,
    {
      subject: `${said.name} sent you an essay by ${writer}`,
      person: { name: `${said.name} sent you an essay`, line: `${article.title}, by ${writer}` },
      // their own words are why somebody opens it
      title: said.words || article.title,
      said: said.words !== "",
      ...(article.cover_media_id && { picture: `${origin}/api/media/${article.cover_media_id}/email?cut=wide` }),
      paragraphs: !said.words && article.subtitle ? [article.subtitle] : [],
      quotes: said.quote ? [{ by: `${said.name.split(/\s+/)[0]} marked this part`, text: said.quote, marked: true }] : [],
      button: { label: "Read the essay", url: `${origin}${said.href}` },
      small: `Reply to this email and your answer goes to ${said.name}, at ${said.from}.`,
      ...stop(address, `${said.name} sent this from ${siteHost()}. You’re not on any mailing list.`),
    },
    said.from,
  );
}

/* ---- introductions (lib/introductions) ---- */

export const introduceMail = (to: string, secret: string, words: string) => {
  const name = getProfile().name;
  return send(to, `introduce:${secret}`, {
    subject: `Your introduction of ${name}`,
    kicker: "Your introduction",
    title: "Is this from you?",
    paragraphs: [`You wrote this about ${name}. Press the button, and ${name} gets to read it.`],
    quotes: [{ by: "You wrote", text: words }],
    button: { label: "Send it in", url: `${siteOrigin()}/email/introduce/${secret}` },
    small: "Your address isn’t shown to anyone but the writer. If you didn’t write this, ignore this email.",
  });
};

export const introducedMail = (to: string, id: string) => {
  const name = getProfile().name;
  return send(to, `introduced:${id}`, {
    subject: `${name} said yes to your introduction`,
    kicker: "Your introduction",
    title: "It has a page of its own.",
    paragraphs: [`${name} has read what you wrote. Send the page to somebody who would like to read ${name} too.`],
    button: { label: "See it", url: `${siteOrigin()}/r/${id}` },
    small: "Want it taken down? Reply to this email.",
  });
};

/* ---- a month for a friend (lib/support/months) ---- */

export const monthMail = (to: string, secret: string, giver: string, joins: boolean, picture: string | null) => {
  const name = getProfile().name;
  return send(to, `month:${secret}`, {
    subject: `Start your month with ${name}`,
    ...(picture && { picture: `${siteOrigin()}/api/media/${picture}/email?cut=wide` }),
    person: { name: `For you, from ${giver}`, line: `A month of everything ${name} writes` },
    title: "Start whenever you like.",
    paragraphs: [`Your month starts when you press the button, and ends by itself.${joins ? ` You also join ${name}’s email list, and can leave it any time.` : ""}`],
    button: { label: "Start my month", url: `${siteOrigin()}/email/month/${secret}` },
    small: "There’s nothing to pay, now or later. If you didn’t ask for this, ignore this email.",
  });
};

export const monthOverMail = (to: string, id: string, giver: string, support: boolean, stays: boolean) => {
  const name = getProfile().name;
  return send(to, `month-over:${id}`, {
    subject: `Your month with ${name} is over`,
    kicker: `A month from ${giver}`,
    title: "Thank you for reading.",
    paragraphs: [`${stays ? `You still get what ${name} writes for everyone.` : `What ${name} writes for everyone is still open to you.`}${support ? " If you’d like to go on reading everything, you can become a supporter." : ""}`],
    button: support ? { label: `Support ${name}`, url: `${siteOrigin()}/support` } : { label: "Read more", url: siteOrigin() },
    small: "This is the only time we ask.",
  });
};
