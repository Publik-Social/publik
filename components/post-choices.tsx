"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Globe, Lock, Users } from "lucide-react";
import { GroupAudience, type PostToGroup } from "@/components/post-to-picker";
import { LanguagePicker } from "@/components/language-picker";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import type { Visibility } from "@/lib/privacy";

/** Who will see it, as a sentence rather than a setting. */
export function whoSees(audience: Visibility, followers: number, group?: PostToGroup): string {
  if (group) return group.private ? `Only members of ${group.name ?? group.handle} will see it.` : `It goes to ${group.name ?? group.handle}, where anyone can read it.`;
  if (audience === "public") return "Everyone can see it.";
  if (followers === 0) return "Nobody follows you yet, so only you will see it.";
  return `Your ${followers === 1 ? "1 follower" : `${followers.toLocaleString("en-GB")} followers`} will see it.`;
}

/**
 * Who sees the post, at the top of the box: an
 * icon and one word, since a lock alone could mean several things; the whole
 * sentence is its name. The language it's written in stands beside it.
 */
export function PostChoices({
  audience,
  onAudience,
  followers,
  groups,
  toGroup,
  onGroup,
  language,
  onLanguage,
  myLanguages,
  open,
  onOpen,
  className = "",
}: {
  audience: Visibility;
  onAudience: (next: Visibility) => void;
  followers: number;
  groups: PostToGroup[];
  /** the group's address, or "" for her own page */
  toGroup: string;
  onGroup: (next: string) => void;
  language: string | null;
  onLanguage: (code: string) => void;
  myLanguages: string[];
  open: boolean;
  onOpen: (open: boolean) => void;
  className?: string;
}) {
  const group = groups.find((g) => g.actorUri === toGroup);
  const Icon = group ? Users : audience === "public" ? Globe : Lock;
  const sentence = whoSees(audience, followers, group);
  return (
    <div className={`flex min-w-0 items-center gap-1.5 ${className}`}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${sentence} Change`}
        title={sentence}
        onClick={() => onOpen(true)}
        className="flex h-9 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg bg-tonal px-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-tonal-hover hover:text-foreground"
      >
        <Icon className="size-[15px] shrink-0" strokeWidth={1.7} />
        <span className="truncate">{group ? (group.name ?? group.handle) : audience === "public" ? "Everyone" : "Followers"}</span>
        <ChevronDown className="size-3.5 shrink-0 opacity-70" strokeWidth={2} aria-hidden />
      </button>
      <LanguagePicker value={language} onChange={onLanguage} mine={myLanguages} soft />
      {/* on the body, clear of the post form */}
      {open &&
        createPortal(
          <Choices
            start={toGroup || audience}
            followers={followers}
            groups={groups}
            onPick={(value) => {
              const isGroup = groups.some((g) => g.actorUri === value);
              onGroup(isGroup ? value : "");
              if (!isGroup) onAudience(value as Visibility);
            }}
            onClose={() => onOpen(false)}
          />,
          document.body,
        )}
    </div>
  );
}

function Choices({
  start,
  followers,
  groups,
  onPick,
  onClose,
}: {
  start: string;
  followers: number;
  groups: PostToGroup[];
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const [who, setWho] = useState(start);
  const pick = (value: string) => {
    setWho(value);
    onPick(value);
  };
  const choice = (value: string, title: string, text: string) => (
    <label
      key={value}
      className="cursor-pointer rounded-(--r-media) border border-input bg-card px-4 py-3 transition-colors hover:bg-muted has-[:checked]:border-highlight has-[:checked]:bg-tile has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-highlight"
    >
      <input type="radio" name="post-audience" value={value} checked={who === value} onChange={() => pick(value)} className="sr-only" />
      <span className="block text-[15px] font-semibold">{title}</span>
      <span className="mt-0.5 block text-[13.5px] text-muted-foreground">{text}</span>
    </label>
  );
  return (
    <Sheet onClose={onClose} label="Who can see this post?">
      <div className="max-h-[70dvh] overflow-y-auto">
        <fieldset>
          <legend className="font-serif text-[25px] leading-tight text-foreground">Who can see this post?</legend>
          <div className="mt-4 grid gap-2.5">
            {choice("public", "Everyone", "Anyone can read it on your page. Your settings decide if search engines and AI assistants can show it too.")}
            {choice("private", "Only followers", followers === 0 ? "Nobody follows you yet, so for now only you can see it." : "Visitors to your page don’t see it.")}
            {groups.map((g) => choice(g.actorUri, g.name ?? g.handle, g.private ? "A group. Only its members see it." : "A group. Its members get it, and anyone can read it there."))}
          </div>
        </fieldset>
        <GroupAudience group={groups.find((g) => g.actorUri === who)} className="mt-3" />
        <p className="mt-3 text-[13.5px] text-muted-foreground">This is for one post. What new posts start with is in Settings, under Privacy.</p>
      </div>
      <Button type="button" size="lg" className="mt-3 w-full" onClick={onClose}>
        Done
      </Button>
    </Sheet>
  );
}
