/**
 * Names of uploaded files. Pictures are fetched by other servers without
 * saying who is asking, so a followers-only post's pictures rest on their
 * addresses being impossible to guess: 32 random characters. Uploads from
 * before 2026-12-23 have 8, and keep them, since other servers link to them.
 */
import { randomBytes } from "node:crypto";

export const newMediaId = (): string => randomBytes(16).toString("hex");

export const isMediaId = (id: string): boolean => /^(?:[0-9a-f]{8}|[0-9a-f]{32})$/.test(id);

/** From before 2026-12-23. */
export const isShortMediaId = (id: string): boolean => id.length < 32;
