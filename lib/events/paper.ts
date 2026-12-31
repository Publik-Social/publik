/**
 * The paper pictures an event or a group can have instead of a photo: one flat paper
 * thing on a flat colour with a few words of the host's own on it. Drawn in
 * her browser, which has the letters for any language, and saved as the
 * picture like any upload, so the page, emails, previews and other servers all
 * show the same one. Without words an event's says the date. The kinds and colours are also
 * read on the server; only drawPaper and paperPicture need a browser.
 */
export type PaperKind = "ticket" | "sheet" | "book" | "place" | "cake" | "bubble" | "house" | "record" | "seeds" | "pot" | "map" | "placard" | "pennant" | "yarn" | "computer";
export type Paper = { kind: PaperKind; words: string };
/** The date as it's written on the thing: 21, "January". Empty until she picks one. */
export type PaperDate = { day: number | string; month: string };

export const PAPERS: Record<PaperKind, { name: string; ground: string; shade: string }> = {
  ticket: { name: "Ticket", ground: "#F47C46", shade: "#CB5627" },
  sheet: { name: "Paper and pencil", ground: "#C9D6EE", shade: "#9DB1D8" },
  book: { name: "Book", ground: "#F2D489", shade: "#D0AC55" },
  place: { name: "Place card", ground: "#BDB557", shade: "#8F8836" },
  cake: { name: "Cake", ground: "#E796C9", shade: "#C46FA6" },
  bubble: { name: "Speech bubble", ground: "#E796C9", shade: "#C46FA6" },
  house: { name: "House", ground: "#C9D6EE", shade: "#9DB1D8" },
  record: { name: "Record", ground: "#E796C9", shade: "#C46FA6" },
  seeds: { name: "Seed packet", ground: "#C9D6EE", shade: "#9DB1D8" },
  pot: { name: "Pot", ground: "#F2D489", shade: "#D0AC55" },
  map: { name: "Map", ground: "#BDB557", shade: "#8F8836" },
  placard: { name: "Placard", ground: "#F47C46", shade: "#CB5627" },
  pennant: { name: "Pennant", ground: "#F47C46", shade: "#CB5627" },
  yarn: { name: "Knitting", ground: "#BDB557", shade: "#8F8836" },
  computer: { name: "Computer", ground: "#E796C9", shade: "#C46FA6" },
};
export const EVENT_KINDS: PaperKind[] = ["ticket", "sheet", "book", "place", "cake"];
export const GROUP_KINDS: PaperKind[] = ["bubble", "house", "book", "record", "seeds", "pot", "sheet", "map", "placard", "pennant", "yarn", "computer"];
export const WORDS_MAX = 40;

export const isKind = (raw: unknown): raw is PaperKind => typeof raw === "string" && Object.hasOwn(PAPERS, raw);

/** As it's kept with the event. Null for an event with a photo or only its date. */
export function readPaper(saved: string | null | undefined): Paper | null {
  if (!saved) return null;
  try {
    const { kind, words } = JSON.parse(saved) as Partial<Paper>;
    return isKind(kind) ? { kind, words: typeof words === "string" ? words : "" } : null;
  } catch {
    return null;
  }
}

const CREAM = "#F6EEE0";
const FOLD = "#DDCDB2";
const INK = "#141210";
const BLUE = "#2B55A3";

/** What the shapes below are measured in; the same proportions as a link preview. */
const W = 640;
const H = 336;
type Ctx = CanvasRenderingContext2D;
/** Where words go: the middle, and how much room there is. */
type Room = { x: number; y: number; w: number; h: number; most: number };

const font = (px: number) => `400 ${px}px Newsreader, Georgia, serif`;

function fill(ctx: Ctx, colour: string, d: string) {
  ctx.fillStyle = colour;
  ctx.fill(new Path2D(d));
}

function rect(x: number, y: number, w: number, h: number) {
  return `M${x} ${y}h${w}v${h}h${-w}Z`;
}

/** The words in one to three lines, as large as they fit. A single long word gets smaller, never cut. */
function write(ctx: Ctx, text: string, { x, y, w, h, most }: Room, colour = INK) {
  const all = text.split(/\s+/).filter(Boolean);
  if (all.length === 0) return;
  let px = most;
  let lines: string[] = [];
  for (; px > 10; px -= 1) {
    ctx.font = font(px);
    ctx.letterSpacing = `${-0.02 * px}px`;
    // the narrowest lines that don't take more of them: "Ask me / anything." rather than "Ask me anything / ."
    for (let count = 1; count <= Math.min(3, all.length); count++) {
      lines = balanced(ctx, all, count);
      if (count * px <= h && lines.every((l) => ctx.measureText(l).width <= w)) return set();
    }
  }
  set();

  function set() {
    ctx.fillStyle = colour;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    lines.forEach((line, i) => ctx.fillText(line, x, y + px * (0.3 + i - (lines.length - 1) / 2)));
  }
}

/** The words in `count` lines whose longest is as short as it can be. */
function balanced(ctx: Ctx, all: string[], count: number): string[] {
  if (count === 1) return [all.join(" ")];
  let best: string[] = [];
  let least = Infinity;
  for (let i = 1; i <= all.length - count + 1; i++) {
    const lines = [all.slice(0, i).join(" "), ...balanced(ctx, all.slice(i), count - 1)];
    const longest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (longest < least) [best, least] = [lines, longest];
  }
  return best;
}

function turned(ctx: Ctx, degrees: number, x: number, y: number, draw: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

/** The same shape first as its hard shadow, then in its own colour. */
function lifted(ctx: Ctx, shade: string, d: string, colour = CREAM) {
  ctx.save();
  ctx.translate(9, 11);
  fill(ctx, shade, d);
  ctx.restore();
  fill(ctx, colour, d);
}

const DRAW: Record<PaperKind, (ctx: Ctx, words: string, date: PaperDate) => void> = {
  ticket(ctx, words, { day, month }) {
    const { ground, shade } = PAPERS.ticket;
    turned(ctx, -3, 320, 168, () => {
      lifted(ctx, shade, "M92 88H548V148a20 20 0 0 0 0 40V248H92V188a20 20 0 0 0 0-40Z");
      ctx.strokeStyle = ground;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.setLineDash([2, 10]);
      ctx.stroke(new Path2D("M420 104V236"));
      ctx.setLineDash([]);
      // without words the date is the ticket, and isn't said again on the stub
      write(ctx, words || `${day} ${month}`, { x: 266, y: 168, w: 268, h: 132, most: 56 });
      if (!words) return;
      write(ctx, String(day), { x: 480, y: 160, w: 84, h: 70, most: 66 }, BLUE);
      write(ctx, month, { x: 480, y: 206, w: 88, h: 26, most: 24 }, BLUE);
    });
  },
  sheet(ctx, words, { day, month }) {
    const { shade } = PAPERS.sheet;
    turned(ctx, 3, 320, 168, () => {
      lifted(ctx, shade, rect(170, 44, 300, 244));
      write(ctx, words || `${day} ${month}`, { x: 320, y: 146, w: 256, h: 152, most: 60 });
    });
    const pencil = (x: number) => x - 20;
    turned(ctx, -24, 470, 254, () => {
      ctx.save();
      ctx.translate(4, 13);
      fill(ctx, shade, `M${pencil(372)} 240H${pencil(550)}V268H${pencil(372)}L${pencil(338)} 254Z`);
      ctx.restore();
      fill(ctx, "#E796C9", rect(pencil(372), 240, 158, 28));
      fill(ctx, "#D67DB5", rect(pencil(372), 249, 158, 10));
      fill(ctx, BLUE, rect(pencil(530), 240, 20, 28));
      fill(ctx, CREAM, `M${pencil(372)} 240L${pencil(338)} 254L${pencil(372)} 268Z`);
      fill(ctx, INK, `M${pencil(350)} 249L${pencil(338)} 254L${pencil(350)} 259Z`);
    });
  },
  book(ctx, words, { day, month }) {
    const { shade } = PAPERS.book;
    turned(ctx, -3, 320, 168, () => {
      lifted(ctx, shade, rect(206, 36, 228, 264), FOLD);
      // the cover over its pages, and its back
      fill(ctx, CREAM, rect(206, 36, 220, 256));
      fill(ctx, BLUE, rect(206, 36, 30, 256));
      write(ctx, words || `${day} ${month}`, { x: 331, y: 148, w: 168, h: 178, most: 52 });
      fill(ctx, "#F47C46", rect(388, 284, 18, 34));
    });
  },
  place(ctx, words, { day, month }) {
    const { shade } = PAPERS.place;
    turned(ctx, -3, 320, 168, () => {
      ctx.save();
      ctx.translate(12, 12);
      fill(ctx, shade, "M176 92H464L500 262H140Z");
      ctx.restore();
      fill(ctx, FOLD, "M190 72H450L464 92H176Z");
      fill(ctx, CREAM, "M176 92H464L500 262H140Z");
      write(ctx, words || `${day} ${month}`, { x: 320, y: 178, w: 268, h: 132, most: 64 });
    });
  },
  cake(ctx, words, { day, month }) {
    const { shade } = PAPERS.cake;
    turned(ctx, -2.5, 320, 168, () => {
      ctx.save();
      ctx.translate(9, 11);
      fill(ctx, shade, `${rect(310, 74, 20, 56)}${rect(190, 126, 260, 150)}M152 274h336a8 8 0 0 1 0 16h-336a8 8 0 0 1 0-16Z`);
      ctx.restore();
      fill(ctx, BLUE, rect(310, 74, 20, 56));
      fill(ctx, "#F2D489", "M320 26C330 42 336 50 336 60A16 16 0 0 1 304 60C304 50 310 42 320 26Z");
      fill(ctx, CREAM, rect(190, 126, 260, 150));
      let icing = "M190 126H450V162";
      for (let x = 450; x > 190; x -= 32.5) icing += "a16.25 16.25 0 0 1 -32.5 0";
      fill(ctx, "#F47C46", `${icing}Z`);
      fill(ctx, BLUE, "M152 274h336a8 8 0 0 1 0 16h-336a8 8 0 0 1 0-16Z");
      write(ctx, words || `${day} ${month}`, { x: 320, y: 224, w: 228, h: 80, most: 58 });
    });
  },
  bubble(ctx, words, { day, month }) {
    turned(ctx, -2.5, 320, 168, () => {
      lifted(ctx, PAPERS.bubble.shade, "M152 56H488a36 36 0 0 1 36 36V204a36 36 0 0 1 -36 36H250L186 292V240H152a36 36 0 0 1 -36 -36V92a36 36 0 0 1 36 -36Z");
      write(ctx, words || `${day} ${month}`, { x: 320, y: 146, w: 340, h: 144, most: 66 });
    });
  },
  // neighbours, a stairwell, a village
  house(ctx, words) {
    turned(ctx, -2, 320, 168, () => {
      const body = "M176 124L320 34L464 124V296H176Z";
      ctx.save();
      ctx.translate(9, 11);
      fill(ctx, PAPERS.house.shade, `${body}${rect(400, 48, 34, 70)}`);
      ctx.restore();
      fill(ctx, BLUE, rect(400, 48, 34, 70));
      fill(ctx, CREAM, body);
      fill(ctx, "#F47C46", "M160 134L320 34L480 134L468 150L320 58L172 150Z");
      write(ctx, words, { x: 320, y: 172, w: 244, h: 104, most: 50 });
      fill(ctx, BLUE, "M296 296V262a24 24 0 0 1 48 0V296Z");
      fill(ctx, "#F2D489", `${rect(212, 246, 40, 32)}${rect(388, 246, 40, 32)}`);
    });
  },
  // a choir, a band, people who listen
  record(ctx, words) {
    turned(ctx, -3, 320, 168, () => {
      const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
      ctx.save();
      ctx.translate(9, 11);
      fill(ctx, PAPERS.record.shade, `${disc(416, 168, 112)}`);
      fill(ctx, PAPERS.record.shade, rect(158, 48, 240, 240));
      ctx.restore();
      fill(ctx, INK, disc(416, 168, 112));
      ctx.strokeStyle = "#45413A";
      ctx.lineWidth = 2;
      for (const r of [98, 84, 70, 56]) ctx.stroke(new Path2D(disc(416, 168, r)));
      fill(ctx, "#F47C46", disc(416, 168, 40));
      fill(ctx, CREAM, disc(416, 168, 6));
      fill(ctx, CREAM, rect(158, 48, 240, 240));
      write(ctx, words, { x: 278, y: 166, w: 200, h: 160, most: 54 });
    });
  },
  // an allotment, plants, nature
  seeds(ctx, words) {
    turned(ctx, 3, 320, 168, () => {
      lifted(ctx, PAPERS.seeds.shade, rect(214, 26, 212, 284));
      fill(ctx, FOLD, rect(214, 26, 212, 24));
      write(ctx, words, { x: 320, y: 100, w: 184, h: 84, most: 42 });
      // a carrot, its leaves over the ground
      fill(ctx, "#8F8836", "M320 206C300 190 292 172 296 156C312 166 320 182 322 200C322 180 330 162 344 152C350 172 342 192 326 206Z");
      fill(ctx, "#F47C46", "M286 208C296 198 344 198 354 208C356 240 336 280 320 300C304 280 284 240 286 208Z");
      ctx.strokeStyle = "#CB5627";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.stroke(new Path2D("M290 222H306M352 236H336M298 252H312"));
    });
  },
  // cooking and eating together
  pot(ctx, words) {
    turned(ctx, -2.5, 320, 176, () => {
      const body = "M176 122H464V240a44 44 0 0 1 -44 44H220a44 44 0 0 1 -44 -44Z";
      const ears = "M176 150H140a14 14 0 0 0 0 40H176ZM464 150H500a14 14 0 0 1 0 40H464Z";
      const lid = "M164 122a14 14 0 0 1 0 -22C210 62 430 62 476 100a14 14 0 0 1 0 22Z";
      const knob = "M298 72V56a10 10 0 0 1 10 -10H332a10 10 0 0 1 10 10V72Z";
      ctx.save();
      ctx.translate(9, 11);
      for (const d of [body, ears, lid, knob]) fill(ctx, PAPERS.pot.shade, d);
      ctx.restore();
      fill(ctx, BLUE, ears);
      fill(ctx, BLUE, knob);
      fill(ctx, CREAM, body);
      fill(ctx, "#F47C46", lid);
      write(ctx, words, { x: 320, y: 202, w: 252, h: 130, most: 60 });
    });
  },
  // walks, runs, trips
  map(ctx, words) {
    turned(ctx, -2, 320, 168, () => {
      const [x, y, w, h, lift] = [128, 56, 96, 216, 18];
      const fold = (i: number) => (i % 2 ? `M${x + i * w} ${y + lift}l${w} ${-lift}v${h}l${-w} ${lift}Z` : `M${x + i * w} ${y}l${w} ${lift}v${h}l${-w} ${-lift}Z`);
      ctx.save();
      ctx.translate(9, 11);
      for (let i = 0; i < 4; i++) fill(ctx, PAPERS.map.shade, fold(i));
      ctx.restore();
      for (let i = 0; i < 4; i++) fill(ctx, i % 2 ? FOLD : CREAM, fold(i));
      ctx.strokeStyle = "#F47C46";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.setLineDash([12, 11]);
      ctx.stroke(new Path2D("M160 262C210 214 236 276 296 254S400 222 462 244"));
      ctx.setLineDash([]);
      fill(ctx, BLUE, "M470 246C456 226 450 218 450 206a20 20 0 0 1 40 0C490 218 484 226 470 246Z");
      fill(ctx, CREAM, "M463 206a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z");
      write(ctx, words, { x: 310, y: 146, w: 316, h: 112, most: 56 });
    });
  },
  // an association, a campaign, people who want something changed
  placard(ctx, words) {
    turned(ctx, -4, 320, 168, () => {
      ctx.save();
      ctx.translate(9, 11);
      fill(ctx, PAPERS.placard.shade, `${rect(308, 200, 24, 200)}${rect(140, 30, 360, 192)}`);
      ctx.restore();
      fill(ctx, "#C08A68", rect(308, 200, 24, 200));
      fill(ctx, CREAM, rect(140, 30, 360, 192));
      write(ctx, words, { x: 320, y: 126, w: 312, h: 152, most: 66 });
    });
  },
  // a team, a club
  pennant(ctx, words) {
    turned(ctx, -3, 320, 168, () => {
      lifted(ctx, PAPERS.pennant.shade, "M100 50L572 168L100 286Z");
      fill(ctx, BLUE, "M100 50L132 58V278L100 286Z");
      write(ctx, words, { x: 250, y: 168, w: 204, h: 92, most: 46 });
    });
  },
  // knitting, sewing, mending: a piece still on its needle, the yarn beside it
  yarn(ctx, words) {
    turned(ctx, -2.5, 320, 168, () => {
      const cloth = `${rect(150, 66, 290, 226)}`;
      const ball = "M424 236a58 58 0 1 0 116 0a58 58 0 1 0 -116 0Z";
      const knob = "M494 56a16 16 0 1 0 32 0a16 16 0 1 0 -32 0Z";
      const needle = `${rect(112, 50, 390, 12)}M112 50L84 56L112 62Z`;
      ctx.save();
      ctx.translate(9, 11);
      for (const d of [cloth, ball, needle, knob]) fill(ctx, PAPERS.yarn.shade, d);
      ctx.restore();
      fill(ctx, CREAM, cloth);
      // knitted rows, top and bottom: small v's side by side
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = 5;
      const row = (y: number) => Array.from({ length: 14 }, (_, i) => `M${158 + i * 20} ${y}l7 10l7 -10`).join("");
      ctx.strokeStyle = "#F47C46";
      ctx.stroke(new Path2D(row(78) + row(92) + row(106) + row(240) + row(254) + row(268)));
      fill(ctx, BLUE, needle);
      fill(ctx, BLUE, knob);
      // the stitches over the needle
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 13;
      ctx.stroke(new Path2D(Array.from({ length: 14 }, (_, i) => `M${161 + i * 20.6} 72L${164 + i * 20.6} 49`).join("")));
      // the other needle, through the ball
      const other = "M376 306L398 298L560 184L554 176ZM548 178a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z";
      ctx.save();
      ctx.translate(9, 11);
      fill(ctx, PAPERS.yarn.shade, other);
      ctx.restore();
      fill(ctx, BLUE, other);
      fill(ctx, "#F47C46", ball);
      ctx.strokeStyle = "#CB5627";
      ctx.lineWidth = 4;
      ctx.stroke(new Path2D("M436 212C468 204 502 228 508 280M450 194C486 192 520 218 526 262M428 242C454 236 480 256 484 292"));
      write(ctx, words, { x: 288, y: 181, w: 236, h: 104, most: 54 });
    });
  },
  // computers, code, making things work
  computer(ctx, words) {
    turned(ctx, -2.5, 320, 168, () => {
      const box = "M184 22H456a18 18 0 0 1 18 18V212a18 18 0 0 1 -18 18H184a18 18 0 0 1 -18 -18V40a18 18 0 0 1 18 -18Z";
      const foot = "M284 230H356L366 254H274Z";
      const keys = "M160 254H480a10 10 0 0 1 10 9L496 298a10 10 0 0 1 -10 10H154a10 10 0 0 1 -10 -10L150 263a10 10 0 0 1 10 -9Z";
      ctx.save();
      ctx.translate(9, 11);
      for (const d of [box, foot, keys]) fill(ctx, PAPERS.computer.shade, d);
      ctx.restore();
      fill(ctx, "#1F3F7D", foot);
      fill(ctx, BLUE, box);
      fill(ctx, CREAM, rect(186, 42, 268, 154));
      fill(ctx, "#F47C46", "M440 213a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z");
      fill(ctx, CREAM, keys);
      let caps = "";
      for (let i = 0; i < 13; i++) caps += rect(164 + i * 24.4, 264, 17, 11);
      fill(ctx, BLUE, `${caps}${rect(164, 283, 42, 11)}${rect(218, 283, 204, 11)}${rect(434, 283, 42, 11)}`);
      write(ctx, words, { x: 320, y: 119, w: 236, h: 124, most: 56 });
    });
  },
};

/** A group's cover: wide, cut a little differently on phones, computers and in previews, so the thing stays well inside. */
const WIDE = { w: 1800, h: 560, k: 1.5 };

/** Draws it in the middle of a canvas of any shape, on its colour. `closer`: larger, for a small picture. */
export function drawPaper(canvas: HTMLCanvasElement, { kind, words }: Paper, date: PaperDate, closer = 1, wide = false): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPERS[kind].ground;
  ctx.fillRect(0, 0, width, height);
  const k = wide ? Math.max(width / WIDE.w, height / WIDE.h) * WIDE.k : Math.min(width / W, height / H) * closer;
  ctx.setTransform(k, 0, 0, k, (width - W * k) / 2, (height - H * k) / 2);
  DRAW[kind](ctx, words.trim(), date);
}

/** The letters have to be there before anything is drawn with them. */
export const lettersFor = (text: string): Promise<unknown> => document.fonts.load(font(50), text || "a").catch(() => {});

/** The finished picture, to be uploaded. `wide`: for a group. */
export async function paperPicture(paper: Paper, date: PaperDate, wide = false): Promise<File> {
  await lettersFor(`${paper.words}${date.day}${date.month}`);
  const canvas = document.createElement("canvas");
  canvas.width = wide ? WIDE.w : 1600;
  canvas.height = wide ? WIDE.h : 840;
  drawPaper(canvas, paper, date, 1, wide);
  // flat colours: smaller and sharper as PNG than as JPEG
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This browser can’t make the picture.");
  return new File([blob], "picture.png", { type: "image/png" });
}
