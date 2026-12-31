/**
 * What waits for the owner's answer in her groups (lib/groups): requests to
 * join and first posts. Shown at the top of Activity and counted on the
 * header badge until answered, like follow requests.
 */
import { listGroupPosts, listGroups, listMembers, type Group, type GroupMember, type GroupPost } from "@/lib/groups";

export type GroupWaiting = { group: Group; joins: GroupMember[]; posts: GroupPost[] };

/** Groups with something waiting, in the order she started them. */
export function listGroupsWaiting(): GroupWaiting[] {
  return listGroups()
    .map((group) => ({ group, joins: listMembers(group.id, "pending"), posts: listGroupPosts(group.id, "waiting") }))
    .filter((w) => w.joins.length + w.posts.length > 0);
}

export function countGroupsWaiting(): number {
  return listGroupsWaiting().reduce((n, w) => n + w.joins.length + w.posts.length, 0);
}
