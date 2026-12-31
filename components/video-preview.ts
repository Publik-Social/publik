/**
 * In the editor: a video's address on a line of its own gets a picture of the
 * video under it, so she sees that it will play in the essay. The text itself
 * is only the link (lib/essay-videos); this is drawn on top and never saved.
 * An event of hers gets its picture the same way (lib/events/invitation).
 */
import { Extension } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { videoOnItsOwn } from "@/lib/essay-videos";
import type { VideoLink } from "@/lib/video-links";

type Shown = { url: string; video: VideoLink } | { url: string; event: string };

/** The address of one of her own events, as she copied it. */
function eventOnItsOwn(href: string, words: string): string | null {
  if (/\s/.test(words.trim()) || !URL.canParse(href)) return null;
  const { origin, pathname } = new URL(href);
  return origin === location.origin && /^\/events\/(?!new$)[\w-]+$/.test(pathname) ? pathname : null;
}

function shownFor(node: PMNode): Shown | null {
  if (node.type.name !== "paragraph" || !node.childCount) return null;
  let href: string | null = null;
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    if (child.isText && !child.text!.trim()) continue;
    const to = child.marks.find((m) => m.type.name === "link")?.attrs.href as string | undefined;
    if (!to || (href && href !== to)) return null;
    href = to;
  }
  if (!href) return null;
  const video = videoOnItsOwn(href, node.textContent);
  if (video) return { url: video.url, video };
  const event = eventOnItsOwn(href, node.textContent);
  return event ? { url: event, event } : null;
}

function draw(video: VideoLink): HTMLElement {
  const box = document.createElement("div");
  box.className = "video-preview";
  box.contentEditable = "false";
  if (video.tall) box.dataset.tall = "";
  const frame = document.createElement("div");
  const words = document.createElement("p");
  words.textContent = `Plays here in the essay, from ${video.site}`;
  box.append(frame, words);
  const api = `/api/video?u=${encodeURIComponent(video.url)}`;
  fetch(api)
    .then((r) => (r.ok ? (r.json() as Promise<{ title: string | null; thumb: boolean }>) : null))
    .then((info) => {
      if (info?.title) words.textContent = `${info.title}. ${words.textContent}`;
      if (!info?.thumb) return;
      const img = document.createElement("img");
      img.alt = "";
      img.onerror = () => img.remove();
      img.src = `${api}&img=1`;
      frame.append(img);
    })
    .catch(() => {});
  return box;
}

function drawEvent(path: string): HTMLElement {
  const box = document.createElement("div");
  box.className = "video-preview";
  box.contentEditable = "false";
  box.dataset.event = "";
  const frame = document.createElement("div");
  const img = document.createElement("img");
  img.alt = "";
  // no picture, no event: it stays a link
  box.style.display = "none";
  img.onload = () => (box.style.display = "");
  img.src = `${path}/cover`;
  frame.append(img);
  const words = document.createElement("p");
  words.textContent = "Your event shows here, and readers can answer it.";
  box.append(frame, words);
  return box;
}

function previews(doc: PMNode): DecorationSet {
  const found: Decoration[] = [];
  // only lines of the text itself: in a quote or a list a link stays a link
  doc.forEach((node, offset) => {
    const shown = shownFor(node);
    // the key keeps the picture in place while she writes elsewhere
    if (shown) found.push(Decoration.widget(offset + node.nodeSize, () => ("video" in shown ? draw(shown.video) : drawEvent(shown.event)), { key: `shown ${shown.url}`, side: -1, ignoreSelection: true }));
  });
  return DecorationSet.create(doc, found);
}

const key = new PluginKey<DecorationSet>("videoPreview");

export const VideoPreview = Extension.create({
  name: "videoPreview",
  addProseMirrorPlugins: () => [
    new Plugin({
      key,
      state: {
        init: (_, { doc }) => previews(doc),
        apply: (tr, old) => (tr.docChanged ? previews(tr.doc) : old),
      },
      props: { decorations: (state) => key.getState(state) },
    }),
  ],
});
