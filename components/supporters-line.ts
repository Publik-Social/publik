/** "The rest is for supporters" in the editor: a line she can put anywhere, once (lib/supporters-line). */
import { Node, type Editor } from "@tiptap/react";

export const SupportersLine = Node.create({
  name: "supportersLine",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  // before the plain divider, which is an <hr> too
  priority: 1000,
  parseHTML: () => [{ tag: 'hr[data-supporters="true"]', priority: 100 }],
  renderHTML: () => ["hr", { "data-supporters": "true" }],
});

/** Where the line is in the text, or null. */
function lineAt(editor: Editor): number | null {
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found == null && node.type.name === "supportersLine") found = pos;
    return found == null;
  });
  return found;
}

export const hasLine = (editor: Editor): boolean => lineAt(editor) != null;

/** Put the line after the second paragraph ("opening"), or after the paragraph she is in ("here"), moving the one there is. */
export function drawLine(editor: Editor, where: "opening" | "here"): void {
  const { doc, selection, schema, tr } = editor.state;
  let at = 0;
  if (where === "here") {
    at = selection.$to.depth > 0 ? selection.$to.after(1) : selection.to;
  } else {
    let paragraphs = 0;
    doc.forEach((node, offset, index) => {
      if (paragraphs >= 2 || index === doc.childCount - 1) return;
      at = offset + node.nodeSize;
      if (node.type.name === "paragraph" && node.content.size > 0) paragraphs++;
    });
  }
  tr.insert(at, schema.nodes.supportersLine.create());
  doc.descendants((node, pos) => {
    if (node.type.name !== "supportersLine") return;
    const from = tr.mapping.map(pos);
    tr.delete(from, from + node.nodeSize);
  });
  editor.view.dispatch(tr.scrollIntoView());
}
