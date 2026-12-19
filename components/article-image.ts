/**
 * Images in articles: Tiptap's Image, written as a figure so an image can
 * carry a caption and a size.
 *
 *   <figure data-size="wide"><img src alt><figcaption>…</figcaption></figure>
 *
 * size: "normal" (text width, the default), "wide" (a little wider than
 * the text) or "full" (the whole window). It reads both figures and the
 * plain <img> earlier articles were saved with.
 */
import Image from "@tiptap/extension-image";
import { mergeAttributes } from "@tiptap/react";

export type ImageSize = "normal" | "wide" | "full";
export const IMAGE_SIZES: ImageSize[] = ["normal", "wide", "full"];
export const CAPTION_MAX = 300;

const imgOf = (el: HTMLElement): HTMLElement | null => (el.tagName === "IMG" ? el : el.querySelector("img"));
const figureOf = (el: HTMLElement): HTMLElement | null => (el.tagName === "FIGURE" ? el : el.closest("figure"));

export const ArticleImage = Image.extend({
  addAttributes() {
    return {
      src: { default: null, parseHTML: (el) => imgOf(el)?.getAttribute("src") ?? null },
      alt: { default: null, parseHTML: (el) => imgOf(el)?.getAttribute("alt") ?? null },
      title: { default: null, parseHTML: (el) => imgOf(el)?.getAttribute("title") ?? null },
      caption: {
        default: "",
        parseHTML: (el) => figureOf(el)?.querySelector("figcaption")?.textContent?.trim().slice(0, CAPTION_MAX) ?? "",
        renderHTML: () => ({}),
      },
      size: {
        default: "normal",
        parseHTML: (el) => {
          const v = figureOf(el)?.getAttribute("data-size");
          return v === "wide" || v === "full" ? v : "normal";
        },
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      // a figure is one image node; its caption is an attribute, not text
      { tag: "figure", getAttrs: (el) => (imgOf(el as HTMLElement)?.getAttribute("src")?.startsWith("data:") === false ? null : false) },
      { tag: 'img[src]:not([src^="data:"])' },
    ];
  },

  renderHTML({ node }) {
    const { src, alt, title, caption, size } = node.attrs as {
      src: string;
      alt: string | null;
      title: string | null;
      caption: string;
      size: ImageSize;
    };
    const img = ["img", mergeAttributes(this.options.HTMLAttributes, { src, alt, title })] as const;
    const figure = size === "normal" ? {} : { "data-size": size };
    return caption ? ["figure", figure, img, ["figcaption", {}, caption]] : ["figure", figure, img];
  },
});
