/**
 * Who sees what you post in a group, said the same way everywhere: the
 * Groups tab, the composer's "Who sees this" and the reply box. (Anna,
 * 2026-12-23: say who can read it, not "public on the web", which sounds
 * like everything is searchable.)
 */
export type AudienceGroup = { name: string | null; handle?: string; private?: boolean };

const nameOf = (g: AudienceGroup) => g.name || g.handle || "the group";

/** One line for the Groups tab. */
export function groupRule(g: AudienceGroup): string {
  return g.private
    ? "Only members see what\u2019s posted here. It reaches them as private copies, like direct messages. Private, not encrypted."
    : "What you post here goes to the group\u2019s members, and anyone who opens the group\u2019s page can read it. It doesn\u2019t go to your followers or your profile.";
}

/** The composer's list: who gets it, and who doesn't. */
export function postAudience(g: AudienceGroup): { yes: string[]; no: string; note: string | null } {
  return g.private
    ? {
        yes: [`Members of ${nameOf(g)} only, as a private copy`],
        no: "Not on the group\u2019s page, not to your followers, not on your profile",
        note: "Private, not encrypted, like a direct message.",
      }
    : {
        yes: [`Members of ${nameOf(g)}, in their own apps`, "Anyone who opens the group\u2019s page can read it"],
        no: "Not sent to your followers, not on your profile",
        note: "The host may check a new member\u2019s first post before it\u2019s shared.",
      };
}

/** Above the reply box. */
export function replyAudience(g: AudienceGroup): string {
  return g.private
    ? `Your reply goes to ${nameOf(g)}. Only its members see it.`
    : `Your reply goes to ${nameOf(g)}. Its members see it, and anyone who opens the group\u2019s page can read it. It doesn\u2019t go to your followers.`;
}
