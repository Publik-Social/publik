"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { InvitationCard } from "@/components/events/invitation-card";
import { VideoEmbed } from "@/components/video-embed";
import type { Invitation } from "@/lib/events/invitation";
import { parseVideoUrl, type VideoLink } from "@/lib/video-links";

type Place = { place: Element } & ({ video: VideoLink } | { event: Invitation });

/**
 * An essay's text on a reading page. The HTML is sanitized and has been
 * through withPlayers (lib/essay-videos) and, for her own essays, withEvents
 * (lib/events/invitation); each place they made gets its player or its event
 * here. Without JavaScript the link is still there.
 */
export function EssayBody({ html, className, events, authed }: { html: string; className: string; events?: Record<string, Invitation>; authed?: boolean }) {
  const body = useRef<HTMLDivElement>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    const found = [...(body.current?.querySelectorAll("[data-video], [data-event]") ?? [])].flatMap((place): Place[] => {
      const event = events?.[place.getAttribute("data-event") ?? ""];
      const video = event ? null : parseVideoUrl(place.getAttribute("data-video") ?? "");
      if (!event && !video) return [];
      place.replaceChildren();
      return [event ? { place, event } : { place, video: video! }];
    });
    // the places are only in the page once the text is
    setPlaces(found);
    // the events come with the text
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);
  return (
    <>
      <div ref={body} className={className} dangerouslySetInnerHTML={{ __html: html }} />
      {places.map((it, i) =>
        "event" in it
          ? createPortal(<InvitationCard event={it.event} authed={authed} className="py-2" />, it.place, `${i} ${it.event.slug}`)
          : createPortal(<VideoEmbed video={it.video} />, it.place, `${i} ${it.video.url}`),
      )}
    </>
  );
}
