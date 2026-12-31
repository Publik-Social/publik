/**
 * A QR code in Publik's shapes: squares that touch flow together with round
 * ends, and the three corner marks are arches, like the pictures of people.
 * The proportions cameras look for (1:1:3:1:1 through each mark) are kept.
 * One unit per square, as SVG path data, for the screen and for a canvas.
 */
const EYE = 7;

/** A rectangle with its own radius for each corner, clockwise from the top left. */
function shape(x: number, y: number, w: number, h: number, [a, b, c, d]: number[]): string {
  const arc = (r: number, dx: number, dy: number) => (r ? `a${r} ${r} 0 0 1 ${dx} ${dy}` : "");
  return `M${x + a} ${y}H${x + w - b}${arc(b, b, b)}V${y + h - c}${arc(c, -c, c)}H${x + d}${arc(d, -d, -d)}V${y + a}${arc(a, a, -a)}z`;
}

const arch = (x: number, y: number, size: number, foot: number) => shape(x, y, size, size, [size / 2, size / 2, foot, foot]);

/** `ink` is filled with the even-odd rule, `dots` are the middles of the corner marks. */
export function codeShape(code: boolean[][]): { ink: string; dots: string } {
  const n = code.length;
  const eyes = [[0, 0], [n - EYE, 0], [0, n - EYE]];
  const inEye = (x: number, y: number) => eyes.some(([ex, ey]) => x >= ex && x < ex + EYE && y >= ey && y < ey + EYE);
  const dark = (x: number, y: number) => Boolean(code[y]?.[x]) && !inEye(x, y);
  let ink = eyes.map(([x, y]) => arch(x, y, EYE, 1.4) + arch(x + 1, y + 1, EYE - 2, 0.6)).join("");
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!dark(x, y)) continue;
      const [up, right, down, left] = [dark(x, y - 1), dark(x + 1, y), dark(x, y + 1), dark(x - 1, y)];
      const r = (one: boolean, two: boolean) => (one || two ? 0 : 0.5);
      ink += shape(x, y, 1, 1, [r(up, left), r(up, right), r(down, right), r(down, left)]);
    }
  }
  return { ink, dots: eyes.map(([x, y]) => arch(x + 2, y + 2, 3, 0.6)).join("") };
}
