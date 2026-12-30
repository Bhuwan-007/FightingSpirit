// Draws one layer's picture. Colours are stand-ins the shader swaps for the player's own:
// red is the main colour, green the shade, blue the ink line, white the bright middle.
import type { Drawing, Layer } from "@/game/look";

const N = 256;
const MAIN = "#ff0000", SHADE = "#00ff00", INK = "#0000ff", WHITE = "#ffffff";
type Draw = (c: CanvasRenderingContext2D) => void;

/** A closed curve through points given from -1 to 1. */
function blob(c: CanvasRenderingContext2D, pts: number[][], round = false) {
  c.beginPath();
  if (!round) pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  else pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (!i) {
      const z = pts[pts.length - 1];
      c.moveTo((z[0] + p[0]) / 2, (z[1] + p[1]) / 2);
    }
    c.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  });
  c.closePath();
}
/** Ink outline, flat colour, a hard-edged shade on one side and a small highlight. */
function cel(c: CanvasRenderingContext2D, path: () => void, shade: () => void, light?: () => void) {
  c.lineJoin = c.lineCap = "round";
  path();
  c.strokeStyle = INK;
  c.lineWidth = 0.13;
  c.stroke();
  c.fillStyle = MAIN;
  c.fill();
  c.save();
  path();
  c.clip();
  c.fillStyle = SHADE;
  shade();
  c.fill();
  if (light) {
    c.fillStyle = WHITE;
    light();
    c.fill();
  }
  c.restore();
}
const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number, ry = r) => {
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, 7);
};
const star = (n: number, inner: number, r = 0.86) => Array.from({ length: n * 2 }, (_, i) => {
  const a = (i / n) * Math.PI - Math.PI / 2;
  const d = i % 2 ? inner : r;
  return [Math.cos(a) * d, Math.sin(a) * d];
});

const PICTURES: Record<Exclude<Layer["shape"], "word" | "drawing">, Draw> = {
  ring: (c) => {
    // A brushed circle: thick and thin, with a couple of breaks.
    for (const [color, w, off] of [[INK, 0.19, 0], [MAIN, 0.13, 0], [WHITE, 0.035, -0.02]] as const) {
      c.strokeStyle = color;
      c.lineCap = "round";
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * 6.283;
        c.lineWidth = w * (0.55 + 0.45 * Math.abs(Math.sin(a * 1.5 + 0.6)));
        c.beginPath();
        c.arc(0, 0, 0.8 + off, a, a + 0.14);
        c.stroke();
      }
    }
    c.strokeStyle = SHADE;
    c.lineWidth = 0.03;
    c.beginPath();
    c.arc(0, 0, 0.66, 0, 7);
    c.stroke();
  },
  star: (c) => cel(c, () => blob(c, star(4, 0.2)), () => blob(c, [[0, 0], [0, 1], [1, 1], [1, 0]]), () => blob(c, star(4, 0.08, 0.45))),
  spike: (c) => cel(c, () => blob(c, [[0, -0.92], [0.17, 0.2], [0.1, 0.9], [-0.1, 0.9], [-0.17, 0.2]]), () => blob(c, [[0.02, -1], [0.4, -1], [0.4, 1], [0.05, 1]]), () => blob(c, [[-0.03, -0.6], [-0.03, 0.6], [-0.08, 0.2]])),
  shard: (c) => cel(c, () => blob(c, [[-0.1, -0.88], [0.46, -0.3], [0.34, 0.52], [-0.08, 0.88], [-0.48, 0.1]]), () => blob(c, [[-0.1, -0.9], [0.06, 0.1], [-0.08, 0.9], [0.6, 0.6], [0.6, -0.4]]), () => blob(c, [[-0.14, -0.6], [-0.06, 0], [-0.36, 0.1]])),
  orb: (c) => cel(c, () => dot(c, 0, 0, 0.78), () => { c.beginPath(); c.arc(0, 0, 1, 0, 7); c.arc(-0.2, -0.2, 0.74, 0, 7, true); }, () => dot(c, -0.28, -0.3, 0.22, 0.17)),
  flame: (c) => cel(c, () => blob(c, [[0.04, -1.05], [0.26, -0.5], [0.5, -0.62], [0.62, 0.1], [0.55, 0.66], [0.1, 0.96], [-0.42, 0.8], [-0.66, 0.3], [-0.46, -0.2], [-0.24, -0.05], [-0.2, -0.6]], true),
    () => blob(c, [[0, 0.98], [0.3, 0.7], [0.36, 0.2], [0.24, -0.3], [0.5, -0.7], [1, 0], [0.8, 1]], true), () => blob(c, [[-0.04, 0.02], [0.16, 0.42], [0.04, 0.74], [-0.26, 0.68], [-0.34, 0.36], [-0.14, 0.3]], true)),
  bolt: (c) => cel(c, () => blob(c, [[0.24, -0.92], [-0.36, 0.06], [-0.02, 0.04], [-0.26, 0.92], [0.42, -0.16], [0.06, -0.14], [0.42, -0.9]]), () => blob(c, [[0.42, -0.9], [0.18, -0.24], [0.42, -0.16], [-0.26, 0.92], [0.9, 0]]), () => blob(c, [[0.18, -0.7], [-0.18, -0.02], [0, -0.1]])),
  slash: (c) => cel(c, () => { c.beginPath(); c.moveTo(-0.92, 0.36); c.quadraticCurveTo(0, -0.72, 0.92, 0.3); c.quadraticCurveTo(0, -0.28, -0.92, 0.36); }, () => { c.beginPath(); c.moveTo(-0.92, 0.36); c.quadraticCurveTo(0, -0.46, 0.92, 0.3); c.quadraticCurveTo(0, -0.1, -0.92, 0.36); },
    () => { c.beginPath(); c.moveTo(-0.5, -0.02); c.quadraticCurveTo(0, -0.42, 0.5, -0.06); c.quadraticCurveTo(0, -0.34, -0.5, -0.02); }),
  petal: (c) => cel(c, () => { c.beginPath(); c.moveTo(0, 0.86); c.bezierCurveTo(-0.8, 0.2, -0.5, -0.7, -0.12, -0.8); c.lineTo(0, -0.6); c.lineTo(0.12, -0.8); c.bezierCurveTo(0.5, -0.7, 0.8, 0.2, 0, 0.86); }, () => blob(c, [[0, 0.9], [0.02, -0.2], [0.9, -0.9], [0.9, 0.9]])),
  feather: (c) => {
    cel(c, () => blob(c, [[0.1, -0.92], [0.36, -0.4], [0.3, 0.1], [0.18, 0.2], [0.2, 0.42], [0, 0.6], [-0.2, 0.4], [-0.12, 0.24], [-0.3, 0.12], [-0.3, -0.4]], true), () => blob(c, [[0.06, -1], [0, 0.7], [0.7, 0.7], [0.7, -1]]));
    c.strokeStyle = INK;
    c.lineWidth = 0.05;
    c.beginPath();
    c.moveTo(0.05, -0.6);
    c.quadraticCurveTo(-0.04, 0.2, 0.02, 0.94);
    c.stroke();
  },
  smoke: (c) => cel(c, () => { c.beginPath(); for (const [x, y, r] of [[-0.4, 0.2, 0.4], [0, -0.22, 0.5], [0.42, 0.14, 0.42], [0, 0.36, 0.44]]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); } }, () => { c.beginPath(); for (const [x, y, r] of [[-0.3, 0.6, 0.44], [0.2, 0.62, 0.5], [0.66, 0.4, 0.4]]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); } }, () => dot(c, -0.14, -0.4, 0.17, 0.11)),
  drop: (c) => cel(c, () => { c.beginPath(); c.moveTo(0, -0.9); c.bezierCurveTo(0.2, -0.3, 0.6, 0, 0.6, 0.32); c.arc(0, 0.32, 0.6, 0, Math.PI); c.bezierCurveTo(-0.6, 0, -0.2, -0.3, 0, -0.9); }, () => { c.beginPath(); c.rect(-1, -1, 2, 2); c.arc(-0.14, 0.2, 0.56, 0, 7, true); }, () => dot(c, -0.24, 0.24, 0.1, 0.2)),
  chain: (c) => {
    for (const [y, r] of [[-0.62, 0.17], [0, 0.17], [0.62, 0.17]]) for (const [color, w] of [[INK, 0.24], [MAIN, 0.14], [WHITE, 0.03]] as const) {
      c.strokeStyle = color;
      c.lineWidth = w;
      dot(c, 0, y, r, 0.25);
      c.stroke();
    }
    for (const y of [-0.31, 0.31]) for (const [color, w] of [[INK, 0.24], [SHADE, 0.14]] as const) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, y - 0.18);
      c.lineTo(0, y + 0.18);
      c.stroke();
    }
  },
  eye: (c) => {
    const lid = () => { c.beginPath(); c.moveTo(-0.92, 0.06); c.quadraticCurveTo(0, -0.86, 0.92, 0.06); c.quadraticCurveTo(0, 0.7, -0.92, 0.06); };
    cel(c, lid, () => { c.beginPath(); c.moveTo(-0.92, 0.06); c.quadraticCurveTo(0, -0.86, 0.92, 0.06); c.quadraticCurveTo(0, -0.46, -0.92, 0.06); });
    c.save();
    lid();
    c.clip();
    for (const [color, r, ry] of [[INK, 0.4, 0.4], [SHADE, 0.33, 0.33], [INK, 0.09, 0.3], [WHITE, 0.07, 0.07]] as const) {
      c.fillStyle = color;
      dot(c, color === WHITE ? -0.15 : 0, color === WHITE ? -0.17 : -0.04, r, ry);
      c.fill();
    }
    c.restore();
  },
  hand: (c) => cel(c, () => {
    c.beginPath();
    const bar = (x: number, y: number, w: number, h: number, a: number) => { c.save(); c.translate(x, y); c.rotate(a); c.roundRect(-w / 2, 0, w, h, w / 2); c.restore(); };
    c.roundRect(-0.38, -0.78, 0.76, 0.86, 0.26);
    bar(-0.28, -0.06, 0.19, 0.78, 0.16);
    bar(-0.08, 0, 0.2, 0.92, 0.04);
    bar(0.13, 0, 0.19, 0.86, -0.07);
    bar(0.31, -0.08, 0.17, 0.66, -0.2);
    bar(-0.3, -0.5, 0.2, 0.66, 0.9);
  }, () => blob(c, [[0.14, -1], [0.2, 0.2], [0.1, 1], [1, 1], [1, -1]])),
  bell: (c) => {
    cel(c, () => { c.beginPath(); c.moveTo(-0.14, -0.72); c.bezierCurveTo(-0.6, -0.6, -0.46, 0.1, -0.66, 0.6); c.lineTo(0.66, 0.6); c.bezierCurveTo(0.46, 0.1, 0.6, -0.6, 0.14, -0.72); c.closePath(); }, () => blob(c, [[0.16, -1], [0.22, 0], [0.3, 1], [1, 1], [1, -1]]), () => blob(c, [[-0.3, -0.4], [-0.24, -0.42], [-0.32, 0.3], [-0.4, 0.3]]));
    c.strokeStyle = INK;
    c.lineWidth = 0.05;
    for (const y of [-0.2, 0.36]) { c.beginPath(); c.moveTo(-0.55, y); c.lineTo(0.55, y); c.stroke(); }
    for (const [color, r] of [[INK, 0.17], [SHADE, 0.11]] as const) { c.fillStyle = color; dot(c, 0, 0.72, r); c.fill(); }
    c.lineWidth = 0.09;
    dot(c, 0, -0.82, 0.1);
    c.stroke();
  },
};

function strokes(c: CanvasRenderingContext2D, drawing: Drawing) {
  c.lineJoin = c.lineCap = "round";
  const go = (color: string, w: number, dx = 0) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    for (const s of drawing) {
      c.beginPath();
      for (let i = 0; i < s.length; i += 2) c.lineTo((s[i] / 50 - 1) * 0.86 + dx, (s[i + 1] / 50 - 1) * 0.86 + dx);
      if (s.length === 2) c.lineTo((s[0] / 50 - 1) * 0.86 + dx + 0.001, (s[1] / 50 - 1) * 0.86 + dx);
      c.stroke();
    }
  };
  go(INK, 0.2);
  go(SHADE, 0.12, 0.015);
  go(MAIN, 0.09);
  go(WHITE, 0.025, -0.01);
}

/** The picture of a layer. Words are wider than tall, so the shape of the canvas follows them. */
export function picture(l: Pick<Layer, "shape" | "word" | "drawing">): { canvas: HTMLCanvasElement; wide: number } {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  if (l.shape === "word") {
    const word = l.word?.trim() || "?";
    const font = `900 italic ${N * 0.66}px "Arial Black", "Yu Gothic", "Noto Sans JP", "Noto Sans", sans-serif`;
    c.font = font;
    const w = Math.ceil(c.measureText(word).width + N * 0.4);
    canvas.width = w;
    canvas.height = N;
    c.font = font;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.strokeStyle = INK;
    c.lineWidth = N * 0.13;
    c.strokeText(word, w / 2, N * 0.53);
    c.fillStyle = SHADE;
    c.fillText(word, w / 2 + N * 0.02, N * 0.55);
    c.fillStyle = MAIN;
    c.fillText(word, w / 2, N * 0.53);
    return { canvas, wide: w / N };
  }
  canvas.width = canvas.height = N;
  c.translate(N / 2, N / 2);
  c.scale(N / 2.2, N / 2.2);
  if (l.shape === "drawing") strokes(c, l.drawing ?? []);
  else PICTURES[l.shape](c);
  return { canvas, wide: 1 };
}

/** The same picture in its real colours, for buttons and the drawing pad. */
export function painted(l: Pick<Layer, "shape" | "word" | "drawing" | "color" | "shade" | "glow">): HTMLCanvasElement {
  const { canvas } = picture(l);
  const c = canvas.getContext("2d")!;
  const img = c.getImageData(0, 0, canvas.width, canvas.height);
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [main, shade, ink] = [rgb(l.color), rgb(l.shade), l.glow ? rgb(l.shade) : [27, 18, 34]];
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const w = Math.min(d[i], d[i + 1], d[i + 2]);
    const [r, g, b] = [d[i] - w, d[i + 1] - w, d[i + 2] - w];
    for (let k = 0; k < 3; k++) d[i + k] = (main[k] * r + shade[k] * g + ink[k] * b) / 255 + w;
  }
  c.putImageData(img, 0, 0);
  return canvas;
}
