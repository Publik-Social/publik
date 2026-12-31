/**
 * Footnotes in the editor: a number in the text and its note in a list at
 * the end, both written in place. They belong together, so taking away one
 * takes the other with it, and the numbers and the order of the notes follow
 * the text. What it stores is described in lib/footnotes.
 */
import { Extension, mergeAttributes, Node, type Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { newFootnoteKey } from "@/lib/footnotes";

const BACK = 'a[href^="#fnref-"]';
const keyOf = (el: Element | null, prefix: string) => el?.getAttribute("href")?.slice(prefix.length) || null;

// These are <a>, <ol> and <li> like the link and the lists, so their rules for
// reading HTML come first. The nodes themselves must not: the first block in
// the schema is what an empty essay starts with.

const FootnoteRef = Node.create({
  name: "footnoteRef",
  group: "inline",
  inline: true,
  atom: true,
  marks: "",
  addAttributes: () => ({
    key: { default: null, rendered: false },
    n: { default: 1, rendered: false },
  }),
  parseHTML: () => [
    {
      tag: 'a[href^="#fn-"]',
      priority: 1100,
      getAttrs: (el) => ({ key: keyOf(el, "#fn-"), n: Number(el.textContent) || 1 }),
    },
  ],
  renderHTML: ({ node }) => ["a", { href: `#fn-${node.attrs.key}` }, String(node.attrs.n)],
  renderText: () => "",
  addNodeView: () => ({ node }) => {
    const dom = document.createElement("sup");
    dom.className = "fn-ref";
    const show = (n: PMNode) => {
      dom.textContent = String(n.attrs.n);
      dom.title = "Go to the footnote";
    };
    show(node);
    return {
      dom,
      update: (next) => {
        if (next.type !== node.type) return false;
        show(next);
        return true;
      },
    };
  },
});

const FootnoteList = Node.create({
  name: "footnotes",
  group: "block",
  content: "footnote+",
  isolating: true,
  selectable: false,
  parseHTML: () => [{ tag: "ol", priority: 1100, getAttrs: (el) => (el.querySelector(`:scope > li > ${BACK}`) ? {} : false) }],
  renderHTML: () => ["ol", 0],
  addNodeView: () => () => {
    const dom = document.createElement("section");
    dom.className = "footnotes";
    dom.setAttribute("aria-label", "Footnotes");
    const contentDOM = dom.appendChild(document.createElement("ol"));
    return { dom, contentDOM };
  },
});

const Footnote = Node.create({
  name: "footnote",
  content: "(text | hardBreak)*",
  isolating: true,
  defining: true,
  selectable: false,
  addAttributes: () => ({ key: { default: null, rendered: false } }),
  parseHTML: () => [
    {
      tag: "li",
      priority: 1100,
      getAttrs: (el) => {
        const key = keyOf(el.querySelector(`:scope > ${BACK}`), "#fnref-");
        return key ? { key } : false;
      },
      // an empty note is stored without its paragraph
      contentElement: (el) => (el as HTMLElement).querySelector<HTMLElement>(":scope > p") ?? document.createElement("p"),
    },
  ],
  renderHTML: ({ node, HTMLAttributes }) => ["li", mergeAttributes(HTMLAttributes), ["p", 0], ["a", { href: `#fnref-${node.attrs.key}` }, "\u21a9\ufe0e"]],
  addNodeView:
    () =>
    ({ node, view, getPos }) => {
      const dom = document.createElement("li");
      const contentDOM = dom.appendChild(document.createElement("p"));
      const back = dom.appendChild(document.createElement("button"));
      back.type = "button";
      back.className = "fn-back";
      back.contentEditable = "false";
      back.tabIndex = -1;
      back.textContent = "\u21a9\ufe0e";
      back.title = "Back to the text";
      back.setAttribute("aria-label", "Back to the text");
      back.addEventListener("mousedown", (e) => e.preventDefault());
      back.addEventListener("click", () => {
        const pos = getPos();
        const key = pos == null ? null : view.state.doc.nodeAt(pos)?.attrs.key;
        if (key) toText(view, key);
      });
      const show = (n: PMNode) => dom.toggleAttribute("data-empty", n.content.size === 0);
      show(node);
      return {
        dom,
        contentDOM,
        update: (next) => {
          if (next.type !== node.type) return false;
          show(next);
          return true;
        },
        ignoreMutation: (m) => m.type !== "selection" && !contentDOM.contains(m.target),
        stopEvent: (e) => back.contains(e.target as globalThis.Node),
      };
    },
});

type Found = { node: PMNode; pos: number };

function survey(doc: PMNode) {
  const refs: Found[] = [];
  const lists: Found[] = [];
  const notes = new Map<string, Found>();
  doc.descendants((node, pos) => {
    if (node.type.name === "footnoteRef") refs.push({ node, pos });
    else if (node.type.name === "footnotes") lists.push({ node, pos });
    else if (node.type.name === "footnote") {
      const had = notes.get(node.attrs.key);
      // the same note twice (a pasted copy): the one with words in it
      if (!had || (had.node.content.size === 0 && node.content.size > 0)) notes.set(node.attrs.key, { node, pos });
    }
    return true;
  });
  return { refs, lists, notes, keys: [...new Set(refs.map((r) => r.node.attrs.key as string))] };
}

/** Numbers and notes after a change: what lost its other half goes, the rest is counted again. */
function tidy(before: EditorState, state: EditorState, kept: Map<string, PMNode>): Transaction | null {
  const old = survey(before.doc);
  const now = survey(state.doc);
  for (const [key, { node }] of old.notes) kept.set(key, node);
  if (now.refs.length === 0 && now.lists.length === 0) return null;

  // a note she took away takes its number along; a number without a note is new, or back again
  const gone = new Set(now.keys.filter((key) => !now.notes.has(key) && old.notes.has(key) && old.keys.includes(key)));
  const keys = now.keys.filter((key) => !gone.has(key));
  const { schema } = state;
  const tr = state.tr;

  const inOrder = now.lists.length === 1 && now.lists[0].node.childCount === keys.length && keys.every((key, i) => now.lists[0].node.child(i).attrs.key === key);
  if (!inOrder && !(keys.length === 0 && now.lists.length === 0)) {
    const notes = keys.map((key) => now.notes.get(key)?.node ?? kept.get(key) ?? schema.nodes.footnote.create({ key }));
    const list = notes.length ? schema.nodes.footnotes.create(null, notes) : null;
    for (const [i, { node, pos }] of [...now.lists.entries()].reverse()) {
      // the last list is where the notes are; others came with something pasted
      if (i === now.lists.length - 1 && list) tr.replaceWith(pos, pos + node.nodeSize, list);
      else tr.delete(pos, pos + node.nodeSize);
    }
    if (now.lists.length === 0 && list) tr.insert(state.doc.content.size, list);
  }
  for (const { node, pos } of [...now.refs].reverse()) {
    const at = tr.mapping.map(pos);
    if (gone.has(node.attrs.key)) tr.delete(at, at + 1);
    else if (node.attrs.n !== keys.indexOf(node.attrs.key) + 1) tr.setNodeAttribute(at, "n", keys.indexOf(node.attrs.key) + 1);
  }
  return tr.docChanged ? tr : null;
}

/** The cursor at the end of a note. */
function toNote(view: EditorView, key: string): void {
  const note = survey(view.state.doc).notes.get(key);
  if (!note) return;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, note.pos + 1 + note.node.content.size)).scrollIntoView());
  view.focus();
}

/** The cursor right after a note's number. */
function toText(view: EditorView, key: string): void {
  const ref = survey(view.state.doc).refs.find((r) => r.node.attrs.key === key);
  if (!ref) return;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, ref.pos + 1)).scrollIntoView());
  view.focus();
}

/** The note the cursor is in. */
function noteAt(state: EditorState): PMNode | null {
  const { $from } = state.selection;
  return $from.parent.type.name === "footnote" ? $from.parent : null;
}

export function canAddFootnote({ state }: Editor): boolean {
  const { selection, schema } = state;
  if (selection instanceof NodeSelection) return false;
  const { $to } = selection;
  return $to.parent.inlineContent && $to.parent.canReplaceWith($to.index(), $to.index(), schema.nodes.footnoteRef);
}

/** A number after the cursor or the selected words, and the cursor in its empty note. */
export function addFootnote(editor: Editor): boolean {
  if (!canAddFootnote(editor)) return false;
  const { state, view } = editor;
  const key = newFootnoteKey();
  view.dispatch(state.tr.insert(state.selection.to, state.schema.nodes.footnoteRef.create({ key })));
  toNote(view, key);
  return true;
}

export const Footnotes = Extension.create({
  name: "footnotesKit",
  // its Enter comes before the paragraph's
  priority: 1100,
  addExtensions: () => [FootnoteRef, FootnoteList, Footnote],
  addKeyboardShortcuts() {
    const back = () => {
      const note = noteAt(this.editor.state);
      if (note) toText(this.editor.view, note.attrs.key);
      return note != null;
    };
    return {
      "Mod-Alt-f": () => addFootnote(this.editor),
      Enter: back,
      Escape: back,
      "Shift-Enter": () => noteAt(this.editor.state) != null && this.editor.commands.setHardBreak(),
      // in an empty note: the footnote goes, and the cursor is where its number was
      Backspace: () => {
        const { state, view } = this.editor;
        const note = noteAt(state);
        if (!note || !state.selection.empty || state.selection.$from.parentOffset > 0) return false;
        if (note.content.size > 0) return true;
        const ref = survey(state.doc).refs.find((r) => r.node.attrs.key === note.attrs.key);
        if (!ref) return false;
        const tr = state.tr.delete(ref.pos, ref.pos + 1);
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, ref.pos)).scrollIntoView());
        return true;
      },
    };
  },
  addProseMirrorPlugins() {
    // notes whose number was cut: pasted back, it finds its words again
    const kept = new Map<string, PMNode>();
    return [
      new Plugin({
        appendTransaction: (trs, before, state) => (trs.some((tr) => tr.docChanged) ? tidy(before, state, kept) : null),
        props: {
          handleClickOn: (view, _pos, node, _nodePos, event, direct) => {
            if (!direct || node.type.name !== "footnoteRef" || event.shiftKey) return false;
            toNote(view, node.attrs.key);
            return true;
          },
        },
      }),
    ];
  },
});
