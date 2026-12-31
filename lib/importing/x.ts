/** Opens the archive X makes. What's in it, and what is read, is in x-format.ts. */
import { openArchive, type Archive } from "@/lib/importing/archive";
import { isMacExtra } from "@/lib/importing/slim";
import { readAccount, readList, readPosts, X_ACCOUNT, X_CLOSED, X_LONG, X_POSTS, type XPost } from "@/lib/importing/x-format";

const LIST_MAX = 300 * 1024 * 1024;

export type XFile = {
  archive: Archive;
  posts: XPost[];
  left: { reposts: number; replies: number; /** in communities and circles */ closed: number };
};

export class NotX extends Error {}

export async function readX(file: string): Promise<XFile> {
  try {
    const archive = await openArchive(file);
    const names = archive.files.map((f) => f.name).filter((name) => !isMacExtra(name));
    const script = async (name: string) => (await archive.read(name, LIST_MAX)).toString("utf8");
    const lists = async (pattern: RegExp) => (await Promise.all(names.filter((name) => pattern.test(name)).map(async (name) => readList(await script(name))))).flat();
    if (!names.some((name) => X_POSTS.test(name))) throw new Error("no tweets.js");
    const about = names.find((name) => X_ACCOUNT.test(name));
    const account = about ? await script(about).then(readAccount).catch(() => null) : null;
    const { posts, left } = readPosts(await lists(X_POSTS), await lists(X_LONG).catch(() => []), account, names);
    return { archive, posts, left: { ...left, closed: (await lists(X_CLOSED).catch(() => [])).length } };
  } catch (error) {
    throw new NotX(String(error));
  }
}
