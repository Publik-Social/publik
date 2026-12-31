"use client";

import { useRef, useState, useTransition } from "react";
import { createPostAction } from "@/app/actions";
import { reloadIfStale } from "@/components/reload-on-update";

/** A server action that ends in a redirect rejects with it; the router has already gone there. */
const redirectOf = (error: unknown) => {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT") ? digest : null;
};

const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/**
 * Sends a post or a story once, however often the button is tapped. On a slow
 * connection the answer can also get lost after the post went out, so each
 * post carries a key: trying the same one again never makes a second
 * (createPostAction).
 */
export function useSendPost({
  onSent,
  onStale,
}: {
  /** it went out */
  onSent: () => void;
  /** the page is from before an update and is about to reload: the last chance to keep her words */
  onStale?: () => void;
}) {
  const [sending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  // a second tap can come before the button has been drawn as sending
  const busy = useRef(false);
  const last = useRef<{ what: string; key: string } | null>(null);

  const send = (form: FormData) => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    // changed since a failed try: that's another post
    const what = JSON.stringify([...form]);
    if (last.current?.what !== what) last.current = { what, key: newKey() };
    form.set("once", last.current.key);
    start(async () => {
      try {
        await createPostAction(form);
      } catch (error) {
        const to = redirectOf(error);
        if (!to) {
          onStale?.();
          if (!reloadIfStale(error)) setFailed(true);
        } else if (!to.includes(";/login")) {
          last.current = null;
          onSent();
        }
      } finally {
        busy.current = false;
      }
    });
  };

  return { send, sending, failed, clearFailed: () => setFailed(false) };
}
