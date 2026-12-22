/**
 * The Community add-on (groups and support from readers). Placeholder until
 * the paid-support work fills it in: self-hosted Publik always has it, and a
 * hosted copy (PUBLIK_HOSTED_BY set) will learn the answer from publik.social.
 */
export const hasCommunity = (): boolean => !process.env.PUBLIK_HOSTED_BY;

/** Where "Upgrade to start a group" goes: explains the add-on and how to add it. */
export const COMMUNITY_PAGE = "/settings/community";
