"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Pencil, RotateCw, Trash2 } from "lucide-react";
import { LikeMark, ReplyMark, RepostMark } from "@/components/icons";
import { deletePostAction, retryDeliveryAction } from "@/app/actions";
import { PostMoreMenu, type MenuItem } from "@/components/post-more-menu";
import { EditPostDialog } from "@/components/edit-post-dialog";
import { Button } from "@/components/ui/button";
import type { Post } from "@/lib/posts";
import type { Reactions } from "@/lib/reactions";

/**
 * Owner-only bar under her post: what came back (likes · boosts ·
 * replies), delivery state with retry, and a ⋯ menu with Copy link and a
 * two-step Delete. Never rendered for the public.
 */
export function PostAdmin({
  post,
  url,
  reactions,
  showStats = true,
}: {
  post: Post;
  url: string;
  reactions: Reactions;
  /** the archive shows the counts itself */
  showStats?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const router = useRouter();
  // stories are ephemeral and never federated; drafts aren't out yet
  const editable = post.kind !== "story" && post.published_at != null;
  // a full article opens in the editor; everything else in the quick dialog
  const edit = () => (post.full_article ? router.push(`/write/${post.id}`) : setEditing(true));
  const menu: MenuItem[] = [
    ...(editable ? [{ label: "Edit", icon: Pencil, onSelect: edit }] : []),
    { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setConfirming(true) },
  ];
  const stats = [
    { n: reactions.likes, icon: LikeMark, label: (n: number) => `${n} ${n === 1 ? "like" : "likes"}` },
    { n: reactions.boosts, icon: RepostMark, label: (n: number) => `${n} ${n === 1 ? "repost" : "reposts"}` },
    { n: reactions.replies, icon: ReplyMark, label: (n: number) => `${n} ${n === 1 ? "reply" : "replies"}` },
  ].filter((s) => showStats && s.n > 0);

  return (
    <div className={`flex flex-wrap items-center gap-1 text-xs ${showStats ? "mt-1.5 -ml-2" : ""}`}>
      {stats.length > 0 && (
        <span
          className="flex items-center gap-3 px-2 text-[13.5px] text-muted-foreground"
          aria-label={stats.map((s) => s.label(s.n)).join(", ")}
        >
          {stats.map(({ n, icon: Icon, label }) => (
            <span key={label(2)} className="flex items-center gap-1" title={label(n)}>
              <Icon className="size-[15px]" strokeWidth={1.6} />
              <span className="tabular-nums">{n}</span>
            </span>
          ))}
        </span>
      )}
      {post.delivery_state === "failed" && (
        <span className="flex items-center gap-1.5 rounded-lg bg-destructive/10 py-1 pr-1 pl-2.5 font-medium text-destructive">
          <AlertCircle className="size-3.5" />
          Delivery failed
          <form action={retryDeliveryAction} className="inline">
            <input type="hidden" name="id" value={post.id} />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-foreground ring-1 ring-border hover:bg-muted"
            >
              <RotateCw className="size-3" />
              Retry
            </button>
          </form>
        </span>
      )}
      {confirming ? (
        // two short buttons so it fits a narrow card in the two-column grid
        <span
          role="group"
          aria-label="Delete this post everywhere?"
          className="ml-auto flex items-center gap-1.5 pl-2"
        >
          <form action={deletePostAction} className="inline">
            <input type="hidden" name="id" value={post.id} />
            <Button type="submit" variant="destructive" size="sm" title="Deletes it here and on every server that has a copy">
              Delete
            </Button>
          </form>
          <Button type="button" variant="secondary" size="sm" autoFocus onClick={() => setConfirming(false)}>
            Keep
          </Button>
        </span>
      ) : (
        <div className="ml-auto">
          <PostMoreMenu
            url={url}
            openOriginal={false}
            items={menu}
          />
        </div>
      )}
      {editable && !post.full_article && <EditPostDialog post={post} open={editing} onClose={() => setEditing(false)} />}
    </div>
  );
}
