/** What a comment beside an essay looks like to a page. Safe for the browser. */
export type EssayComment = {
  id: string;
  /** the exact words it's about, or "" when it's about the whole essay */
  quote: string;
  /** what stands right before them, to find the place when the words come twice */
  prefix: string;
  words: string;
  name: string;
  /** the writer's own */
  mine: boolean;
  at: string;
  answer: string | null;
  /** only the writer sees it, until they say yes */
  waiting: boolean;
  /** the person said it may be in a newsletter */
  may_quote: boolean;
};

/** A sentence a friend sent, with their line, on the page it opens. */
export type SentLine = { quote: string; prefix: string; words: string; name: string };

/** Who is reading, as far as commenting goes. */
export type Commenter = { is: "writer" } | { is: "known"; name: string } | { is: "new" } | { is: "guest" };

export const COMMENT_MAX = { quote: 600, prefix: 40, words: 3000, name: 60 };

/** Text without its spaces: a selection in a browser and the stored essay break lines differently. */
export const squeeze = (text: string): string => text.replace(/[\s\u00ad\u200b]+/g, "");
