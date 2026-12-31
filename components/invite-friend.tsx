"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, UserPlus, X } from "lucide-react";
import { codeShape } from "@/components/code-shape";
import { Card } from "@/components/setting-parts";
import { Button, buttonVariants } from "@/components/ui/button";

const WORDS = "Hi! I have my own Publik now, for photos and writing. Come and follow me there, or get one of your own:";

/**
 * Invite a friend, in one tap. The phone's own share sheet opens with a short message
 * and her link; where there is none, both are copied, ready to paste. The
 * link goes to her follow page, which has both ways in: following her, by
 * email too when she sends essays, and a Publik of one's own.
 */
function useInvite(words = WORDS) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const invite = async () => {
    const url = `${window.location.origin}/follow?invited`;
    const text = `${words}\n${url}`;
    if (navigator.share) {
      try {
        // the link is part of the text: given apart, Messages and others keep only the link
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 4000);
    } catch {}
  };
  return { copied, invite };
}

const never = () => () => {};
/** Whether there is a share sheet. Most computers have none, and the button then says that it copies. */
const useShares = () => useSyncExternalStore(never, () => "share" in navigator, () => true);

/** In the menu. */
export function InviteRow({ className, iconClassName }: { className: string; iconClassName: string }) {
  return (
    <Link href="/invite" className={className}>
      <span className={iconClassName}><UserPlus className="size-[18px]" strokeWidth={1.5} /></span> Invite friends
    </Link>
  );
}

/** The top of /invite: her message, which she can change, and one button. */
export function InviteCard({ link }: { link: string }) {
  const [words, setWords] = useState(WORDS);
  const { copied, invite } = useInvite(words);
  const shares = useShares();
  return (
    <Card className="px-5! py-5!">
      <h2 className="font-serif text-[22px] leading-[26px] tracking-[-0.015em]">Send your link</h2>
      <textarea
        aria-label="Your message"
        value={words}
        onChange={(e) => setWords(e.target.value)}
        className="mt-3 field-sizing-content block w-full resize-none bg-transparent font-serif text-[18px] leading-normal outline-none"
      />
      <p className="mt-1 text-[15px] font-medium text-highlight wrap-anywhere">{link.replace(/^https?:\/\//, "").replace("?invited", "")}</p>
      <Button size="lg" onClick={invite} className="mt-5 w-full sm:w-auto">
        <span role="status">{copied ? "Copied. Paste it to a friend" : shares ? "Send to a friend" : "Copy message and link"}</span>
      </Button>
      <p className="mt-3 text-xs text-muted-foreground">You choose who gets it. Publik never writes to your friends.</p>
    </Card>
  );
}

/** Her link as a code that fills the screen, for a friend beside her: her picture on top, in one big arch. */
export function ShowCode({ code, first, avatar, site }: { code: boolean[][]; first: string; avatar: string | null; site: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { ink, dots } = codeShape(code);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => ref.current?.showModal()}>Show code</Button>
      <dialog
        ref={ref}
        aria-label="Your code"
        onClick={(e) => e.target === ref.current && ref.current.close()}
        className="m-auto w-[min(340px,calc(100vw-40px))] bg-transparent text-center text-foreground backdrop:bg-black/45 backdrop:backdrop-blur-sm"
      >
        {/* always light, also in the dark: a camera needs dark squares on white */}
        <div className="rounded-t-[170px] rounded-b-(--r-panel) bg-white px-9 pt-9 pb-7 text-[#0F1D36]">
          {avatar && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="mx-auto h-[104px] w-[90px] rounded-t-[45px] rounded-b-[10px] object-cover" />
          )}
          <h2 className={`font-display text-[32px] leading-none tracking-[-0.022em] ${avatar ? "mt-4" : "mt-12"}`}>Come and <i>find me</i></h2>
          <svg viewBox={`0 0 ${code.length} ${code.length}`} className="mt-6 w-full" role="img" aria-label={`A code that opens ${first}’s Publik`}>
            <path d={ink} fill="#0F1D36" fillRule="evenodd" />
            <path d={dots} fill="#2B55A3" />
          </svg>
          <p className="mt-5 font-serif text-[19px] leading-tight wrap-anywhere">{site}</p>
        </div>
        <button type="button" autoFocus onClick={() => ref.current?.close()} aria-label="Close" className="mx-auto mt-4 flex size-11 items-center justify-center rounded-full bg-white text-[#0F1D36]"><X className="size-5" /></button>
      </dialog>
    </>
  );
}

/** On People. */
export function InviteButton() {
  const { copied, invite } = useInvite();
  return (
    <button type="button" onClick={invite} className={buttonVariants({ variant: "secondary", size: "sm", className: "font-sans tracking-normal normal-case" })}>
      {copied ? <Check className="size-4" /> : <UserPlus className="size-4" />}
      <span role="status">{copied ? "Copied. Paste it to a friend" : "Invite a friend"}</span>
    </button>
  );
}
