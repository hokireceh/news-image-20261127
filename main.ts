// news-image-20261127 — "The World in One Day"
// A front-page newspaper image summing up Friday 27 November 2026.
// Pure TypeScript, standard library only, no network, fully deterministic:
// the same run always writes the same bytes to /output/entry.png.
//
// How it works: a tiny rasterizer draws into an indexed-colour canvas
// (16-colour palette, 4 bits per pixel), a hand-made 5x7 bitmap font
// renders the text, and a small PNG encoder writes the file with
// stored (uncompressed) DEFLATE blocks, so the output is byte-stable.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const W = 1024;
export const H = 1024;

// ---------------------------------------------------------------- palette
// 0 paper, 1 ink, 2 red, 3 blue, 4 navy, 5 teal, 6 gold, 7 grey,
// 8 light grey, 9 green, 10 orange, 11 sky, 12 dark red, 13 white,
// 14 purple, 15 brown
const PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [247, 243, 232], [20, 20, 20], [179, 39, 30], [29, 78, 158],
  [20, 38, 74], [14, 124, 123], [201, 162, 39], [107, 107, 107],
  [216, 210, 192], [46, 125, 50], [217, 108, 0], [127, 179, 213],
  [122, 26, 20], [255, 255, 255], [91, 44, 111], [110, 75, 42],
];
const PAPER = 0, INK = 1, RED = 2, BLUE = 3, NAVY = 4, TEAL = 5, GOLD = 6,
  GREY = 7, LGREY = 8, GREEN = 9, ORANGE = 10, SKY = 11, DRED = 12,
  WHITE = 13, PURPLE = 14, BROWN = 15;

// ------------------------------------------------------------------- font
// Hand-made 5x7 bitmap font, uppercase only. Each glyph is 7 rows of 5
// bits, written as "1" for a filled pixel and "0" for empty.
const GLYPHS: Record<string, string> = {
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01110/10001/10000/10000/10000/10001/01110",
  D: "11110/10001/10001/10001/10001/10001/11110",
  E: "11111/10000/10000/11110/10000/10000/11111",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01110/10001/10000/10111/10001/10001/01111",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "01110/00100/00100/00100/00100/00100/01110",
  J: "00111/00010/00010/00010/00010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10010/01101",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/11011/10001",
  X: "10001/10001/01010/00100/01010/10001/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111",
  "0": "01110/10001/10011/10101/11001/10001/01110",
  "1": "00100/01100/00100/00100/00100/00100/01110",
  "2": "01110/10001/00001/00110/01000/10000/11111",
  "3": "11110/00001/00001/01110/00001/00001/11110",
  "4": "00010/00110/01010/10010/11111/00010/00010",
  "5": "11111/10000/11110/00001/00001/10001/01110",
  "6": "00110/01000/10000/11110/10001/10001/01110",
  "7": "11111/00001/00010/00100/01000/01000/01000",
  "8": "01110/10001/10001/01110/10001/10001/01110",
  "9": "01110/10001/10001/01111/00001/00010/01100",
  " ": "00000/00000/00000/00000/00000/00000/00000",
  ".": "00000/00000/00000/00000/00000/01100/01100",
  ",": "00000/00000/00000/00000/01100/00100/01000",
  ":": "00000/01100/01100/00000/01100/01100/00000",
  ";": "00000/01100/01100/00000/01100/00100/01000",
  "'": "00100/00100/01000/00000/00000/00000/00000",
  '"': "01010/01010/00000/00000/00000/00000/00000",
  "-": "00000/00000/00000/01110/00000/00000/00000",
  "(": "00010/00100/01000/01000/01000/00100/00010",
  ")": "01000/00100/00010/00010/00010/00100/01000",
  "/": "00001/00010/00010/00100/01000/01000/10000",
  "%": "11001/11010/00010/00100/01000/01011/10011",
  $: "00100/01111/10100/01110/00101/11110/00100",
  "&": "01100/10010/10100/01000/10101/10010/01101",
  "!": "00100/00100/00100/00100/00100/00000/00100",
  "?": "01110/10001/00001/00110/00100/00000/00100",
  "+": "00000/00100/00100/11111/00100/00100/00000",
  "=": "00000/00000/11111/00000/11111/00000/00000",
  "*": "00000/10101/01110/11111/01110/10101/00000",
};

// ------------------------------------------------------------------ canvas
class Canvas {
  readonly w = W;
  readonly h = H;
  readonly px = new Uint8Array(W * H).fill(PAPER);

  set(x: number, y: number, c: number): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.px[y * W + x] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  hline(x: number, y: number, w: number, c: number): void {
    this.rect(x, y, w, 1, c);
  }
  vline(x: number, y: number, h: number, c: number): void {
    this.rect(x, y, 1, h, c);
  }
  frame(x: number, y: number, w: number, h: number, c: number, t = 1): void {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, x = x0, y = y0;
    for (;;) {
      this.set(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }
  circle(cx: number, cy: number, r: number, c: number): void {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
  }
  ring(cx: number, cy: number, r: number, c: number, t = 2): void {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      for (let k = 0; k < t; k++) {
        this.set(Math.round(cx + (r - k) * Math.cos(rad)),
                 Math.round(cy + (r - k) * Math.sin(rad)), c);
      }
    }
  }
  triangle(x0: number, y0: number, x1: number, y1: number,
           x2: number, y2: number, c: number): void {
    const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
    const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
    const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
        const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
        const g = 1 - a - b;
        if (a >= 0 && b >= 0 && g >= 0) this.set(x, y, c);
      }
  }
  // Filled polygon from a list of [x, y] vertices (scanline fill).
  polygon(pts: ReadonlyArray<readonly [number, number]>, c: number): void {
    let minY = Infinity, maxY = -Infinity;
    for (const [, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
          xs.push(Math.round(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0)));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = xs[i]; x <= xs[i + 1]; x++) this.set(x, y, c);
    }
  }
}

// -------------------------------------------------------------------- text
function glyph(ch: string): string[] {
  return (GLYPHS[ch] ?? GLYPHS["?"] ?? "00000/00000/00000/00000/00000/00000/00000").split("/");
}
function textWidth(s: string, scale: number): number {
  if (!s) return 0;
  return s.length * (5 * scale + scale) - scale;
}
function drawText(cv: Canvas, x: number, y: number, s: string,
                  scale: number, c: number): number {
  let cx = x;
  for (const ch of s) {
    const rows = glyph(ch);
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (rows[r][col] === "1")
          cv.rect(cx + col * scale, y + r * scale, scale, scale, c);
    cx += 5 * scale + scale;
  }
  return cx;
}
function drawTextCentered(cv: Canvas, cx: number, y: number, s: string,
                          scale: number, c: number): void {
  drawText(cv, cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}
// Greedy word wrap; returns lines that fit maxW pixels at the given scale.
function wrap(s: string, scale: number, maxW: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (textWidth(test, scale) <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawPara(cv: Canvas, x: number, y: number, s: string, scale: number,
                  c: number, maxW: number, leading?: number): number {
  const lh = leading ?? 7 * scale + 4;
  let yy = y;
  for (const ln of wrap(s, scale, maxW)) {
    drawText(cv, x, yy, ln, scale, c);
    yy += lh;
  }
  return yy;
}
function kicker(cv: Canvas, x: number, y: number, label: string,
                bg: number, w: number): void {
  cv.rect(x, y, w, 26, bg);
  drawText(cv, x + 10, y + 6, label, 2, WHITE);
}

// -------------------------------------------------------------------- PNG
// Palette PNG, 4 bits per pixel, filter 0 on every scanline, DEFLATE
// stored blocks (no compression). Deterministic by construction.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function u32be(n: number): Uint8Array {
  return Uint8Array.of((n >>> 24) & 0xff, (n >>> 16) & 0xff,
                       (n >>> 8) & 0xff, n & 0xff);
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  out.set(u32be(data.length), 0);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  const crcIn = new Uint8Array(4 + data.length);
  crcIn.set(new TextEncoder().encode(type), 0);
  crcIn.set(data, 4);
  out.set(u32be(crc32(crcIn)), 8 + data.length);
  return out;
}
function adler32(buf: Uint8Array): number {
  let a = 1, b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}
function encodePng(cv: Canvas): Uint8Array {
  // Raw image data: filter byte 0 + packed 4-bit pixels per row.
  const rowBytes = Math.ceil(W / 2);
  const raw = new Uint8Array(H * (1 + rowBytes));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + rowBytes)] = 0;
    for (let x = 0; x < W; x += 2) {
      const hi = cv.px[y * W + x] & 0x0f;
      const lo = x + 1 < W ? cv.px[y * W + x + 1] & 0x0f : 0;
      raw[y * (1 + rowBytes) + 1 + (x >> 1)] = (hi << 4) | lo;
    }
  }
  // zlib stream: header 0x78 0x01, stored DEFLATE blocks, adler32.
  const parts: Uint8Array[] = [Uint8Array.of(0x78, 0x01)];
  let off = 0;
  while (off < raw.length) {
    const n = Math.min(65535, raw.length - off);
    const last = off + n >= raw.length ? 1 : 0;
    const hdr = new Uint8Array(5);
    hdr[0] = last;
    hdr[1] = n & 0xff; hdr[2] = (n >>> 8) & 0xff;
    hdr[3] = (~n) & 0xff; hdr[4] = ((~n) >>> 8) & 0xff;
    parts.push(hdr, raw.subarray(off, off + n));
    off += n;
  }
  parts.push(u32be(adler32(raw)));
  const zlen = parts.reduce((a, p) => a + p.length, 0);
  const zlib = new Uint8Array(zlen);
  let p = 0;
  for (const part of parts) { zlib.set(part, p); p += part.length; }

  const ihdr = new Uint8Array(13);
  ihdr.set(u32be(W), 0); ihdr.set(u32be(H), 4);
  ihdr[8] = 4; // bit depth 4
  ihdr[9] = 3; // colour type 3: palette
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const plte = new Uint8Array(PALETTE.length * 3);
  PALETTE.forEach(([r, g, b], i) => { plte[i * 3] = r; plte[i * 3 + 1] = g; plte[i * 3 + 2] = b; });

  const sig = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  const out = new Uint8Array(8 + 25 + (12 + plte.length) + (12 + zlib.length) + 12);
  let o = 0;
  out.set(sig, o); o += 8;
  const c1 = chunk("IHDR", ihdr); out.set(c1, o); o += c1.length;
  const c2 = chunk("PLTE", plte); out.set(c2, o); o += c2.length;
  const c3 = chunk("IDAT", zlib); out.set(c3, o); o += c3.length;
  const c4 = chunk("IEND", new Uint8Array(0)); out.set(c4, o); o += c4.length;
  return out;
}

// ------------------------------------------------------------ illustrations
// Small geometric scenes, one per story. All coordinates are fixed, so the
// picture is identical on every run.

function drawShipJet(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // Sky, sea, a bulk carrier and a jet above it.
  cv.rect(x, y, w, h, SKY);
  cv.rect(x, y + Math.floor(h * 0.62), w, h - Math.floor(h * 0.62), BLUE);
  for (let i = 0; i < 5; i++)
    cv.hline(x + 8 + i * 52, y + Math.floor(h * 0.62) + 14 + (i % 2) * 12, 34, WHITE);
  // Jet: fuselage + wings + tail, with motion dashes.
  const jx = x + 30, jy = y + 26;
  cv.polygon([[jx, jy + 6], [jx + 96, jy + 6], [jx + 112, jy + 12],
              [jx + 96, jy + 18], [jx, jy + 18]], INK);
  cv.polygon([[jx + 44, jy + 6], [jx + 62, jy - 12], [jx + 74, jy + 6]], INK);
  cv.polygon([[jx + 44, jy + 18], [jx + 62, jy + 36], [jx + 74, jy + 18]], INK);
  cv.polygon([[jx + 8, jy + 6], [jx + 16, jy - 8], [jx + 24, jy + 6]], INK);
  for (let i = 0; i < 4; i++)
    cv.hline(x + w - 150 - i * 26, jy + 10, 18, WHITE);
  // Ship hull + containers + bridge.
  const sy = y + Math.floor(h * 0.62) - 34;
  cv.polygon([[x + 20, sy + 34], [x + 34, sy], [x + w - 30, sy],
              [x + w - 16, sy + 34]], NAVY);
  cv.rect(x + 52, sy - 26, 46, 26, RED);
  cv.rect(x + 102, sy - 26, 46, 26, GOLD);
  cv.rect(x + 152, sy - 26, 46, 26, TEAL);
  cv.rect(x + 202, sy - 26, 46, 26, ORANGE);
  cv.rect(x + w - 66, sy - 52, 40, 52, WHITE);
  cv.frame(x + w - 66, sy - 52, 40, 52, INK, 2);
  cv.rect(x + 20, sy + 34, w - 36, 6, DRED);
}

function drawFlags(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // Two flag panels: United States stripes, Ukraine blue over yellow,
  // with a speech bubble carrying the word STRANGE.
  const fw = Math.floor(w / 2) - 8;
  cv.rect(x, y, fw, h, WHITE);
  cv.frame(x, y, fw, h, INK, 2);
  for (let i = 0; i < 6; i++)
    cv.rect(x + 4, y + 6 + i * 16, fw - 8, 7, i % 2 === 0 ? RED : WHITE);
  cv.rect(x + 4, y + 6, 62, 40, NAVY);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++)
      cv.circle(x + 12 + c * 14, y + 14 + r * 12, 2, WHITE);
  const ux = x + fw + 16;
  cv.rect(ux, y, fw, h, WHITE);
  cv.frame(ux, y, fw, h, INK, 2);
  cv.rect(ux + 4, y + 6, fw - 8, Math.floor((h - 12) / 2), BLUE);
  cv.rect(ux + 4, y + 6 + Math.floor((h - 12) / 2), fw - 8,
          h - 12 - Math.floor((h - 12) / 2), GOLD);
  cv.rect(x + 16, y + h + 12, w - 32, 34, NAVY);
  drawText(cv, x + 26, y + h + 22, "\"STRANGE\"", 2, WHITE);
}

function drawDrone(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // A quadcopter drone over a plant, with a flame.
  cv.rect(x, y, w, h, LGREY);
  const cx = x + Math.floor(w / 2), cy = y + 44;
  cv.line(cx - 44, cy - 30, cx + 44, cy + 30, INK);
  cv.line(cx + 44, cy - 30, cx - 44, cy + 30, INK);
  for (const [rx, ry] of [[cx - 44, cy - 30], [cx + 44, cy - 30],
                          [cx - 44, cy + 30], [cx + 44, cy + 30]] as const) {
    cv.circle(rx, ry, 12, INK);
    cv.hline(rx - 18, ry, 36, INK);
  }
  cv.rect(cx - 16, cy - 10, 32, 20, DRED);
  cv.circle(cx, cy, 5, WHITE);
  // Plant / facility below.
  cv.rect(x + 8, y + h - 44, 44, 44, GREY);
  cv.rect(x + 58, y + h - 60, 40, 60, BROWN);
  cv.rect(x + 104, y + h - 34, 48, 34, GREY);
  cv.rect(x + 66, y + h - 78, 6, 20, INK);
  // Flame.
  cv.polygon([[x + w - 70, y + h - 8], [x + w - 52, y + h - 52],
              [x + w - 34, y + h - 8]], ORANGE);
  cv.polygon([[x + w - 62, y + h - 8], [x + w - 52, y + h - 34],
              [x + w - 42, y + h - 8]], RED);
}

function drawCourt(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // A courthouse: pediment, columns, steps — plus a maple leaf.
  cv.rect(x, y, w, h, LGREY);
  cv.polygon([[x + 10, y + 30], [x + Math.floor(w / 2), y + 6],
              [x + w - 10, y + 30]], NAVY);
  cv.rect(x + 14, y + 30, w - 28, 6, NAVY);
  for (let i = 0; i < 4; i++) {
    const px = x + 26 + i * Math.floor((w - 52) / 3);
    cv.rect(px, y + 40, 12, h - 62, WHITE);
    cv.frame(px, y + 40, 12, h - 62, INK, 1);
  }
  cv.rect(x + 10, y + h - 22, w - 20, 6, INK);
  cv.rect(x + 6, y + h - 14, w - 12, 6, INK);
  // Maple leaf, red, bottom right.
  const lx = x + w - 58, ly = y + h - 58;
  cv.polygon([[lx + 20, ly], [lx + 26, ly + 14], [lx + 40, ly + 8],
              [lx + 32, ly + 22], [lx + 44, ly + 24], [lx + 30, ly + 34],
              [lx + 34, ly + 44], [lx + 20, ly + 38], [lx + 6, ly + 44],
              [lx + 10, ly + 34], [lx - 4, ly + 24], [lx + 8, ly + 22],
              [lx, ly + 8], [lx + 14, ly + 14]], RED);
  cv.line(lx + 20, ly + 38, lx + 20, ly + 50, RED);
}

function drawVirus(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // A virus particle: spiked circle, with a case-count banner.
  cv.rect(x, y, w, h, WHITE);
  const cx = x + Math.floor(w / 2), cy = y + Math.floor(h / 2) - 8;
  for (let a = 0; a < 360; a += 30) {
    const rad = (a * Math.PI) / 180;
    cv.line(Math.round(cx + 26 * Math.cos(rad)), Math.round(cy + 26 * Math.sin(rad)),
            Math.round(cx + 40 * Math.cos(rad)), Math.round(cy + 40 * Math.sin(rad)), RED);
    cv.circle(Math.round(cx + 42 * Math.cos(rad)),
              Math.round(cy + 42 * Math.sin(rad)), 4, RED);
  }
  cv.circle(cx, cy, 26, RED);
  cv.circle(cx - 8, cy - 8, 6, DRED);
  cv.circle(cx + 9, cy + 6, 5, DRED);
  cv.circle(cx + 4, cy - 12, 4, DRED);
  cv.rect(x + 8, y + h - 34, w - 16, 26, DRED);
  drawTextCentered(cv, x + Math.floor(w / 2), y + h - 26, "12,021 CASES", 1, WHITE);
}

function drawBank(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // A gold coin marked EURO on a navy field, ringed by stars.
  cv.rect(x, y, w, h, NAVY);
  const cx = x + Math.floor(w / 2), cy = y + Math.floor(h / 2);
  cv.circle(cx, cy, 40, GOLD);
  cv.ring(cx, cy, 40, INK, 2);
  cv.ring(cx, cy, 30, INK, 2);
  drawTextCentered(cv, cx, cy - 22, "EURO", 2, INK);
  drawTextCentered(cv, cx, cy + 6, "ECB", 2, INK);
  for (let a = 0; a < 360; a += 30) {
    const rad = (a * Math.PI) / 180;
    cv.circle(Math.round(cx + 50 * Math.cos(rad)),
              Math.round(cy + 50 * Math.sin(rad)), 3, GOLD);
  }
}

function drawStorm(cv: Canvas, x: number, y: number, size: number): void {
  // A snowflake: six arms with barbs, plus falling dots.
  const cx = x + Math.floor(size / 2), cy = y + Math.floor(size / 2);
  for (let a = 0; a < 6; a++) {
    const rad = (a * Math.PI) / 3;
    const ex = Math.round(cx + (size / 2 - 4) * Math.cos(rad));
    const ey = Math.round(cy + (size / 2 - 4) * Math.sin(rad));
    cv.line(cx, cy, ex, ey, BLUE);
    const mx = Math.round(cx + (size / 4) * Math.cos(rad));
    const my = Math.round(cy + (size / 4) * Math.sin(rad));
    cv.line(mx, my, Math.round(mx + 8 * Math.cos(rad + 0.6)),
            Math.round(my + 8 * Math.sin(rad + 0.6)), BLUE);
    cv.line(mx, my, Math.round(mx + 8 * Math.cos(rad - 0.6)),
            Math.round(my + 8 * Math.sin(rad - 0.6)), BLUE);
  }
  cv.circle(cx, cy, 4, BLUE);
  cv.circle(x + 4, y + size - 6, 2, SKY);
  cv.circle(x + size - 6, y + 8, 2, SKY);
}

// ------------------------------------------------------------------ layout
// A front page: masthead with the date, one lead story, two stories in a
// second row, three in a third row, and a storm strip along the foot.
// Every story is a real event of Friday 27 November 2026.

function drawFrontPage(cv: Canvas): void {
  cv.frame(8, 8, 1008, 1008, INK, 3);

  // Masthead.
  drawTextCentered(cv, 512, 30, "THE WORLD IN ONE DAY", 5, INK);
  cv.hline(24, 76, 976, INK);
  drawTextCentered(cv, 512, 88, "FRIDAY, 27 NOVEMBER 2026", 4, DRED);
  drawTextCentered(cv, 512, 124, "SEVEN STORIES FROM EVERY CORNER OF THE GLOBE", 2, INK);
  cv.rect(24, 146, 976, 4, RED);
  cv.hline(24, 152, 976, INK);

  // ---- Lead story: the U.S. jet and the Iran blockade.
  kicker(cv, 40, 184, "MIDDLE EAST - IRAN BLOCKADE", RED, 340);
  drawPara(cv, 40, 220, "U.S. JET DISABLES SHIP RUNNING IRAN BLOCKADE", 3, INK, 600, 25);
  drawPara(cv, 40, 280,
    "A U.S. JET FIRED ON THE PALAU-FLAGGED CARRIER PACIFIC ARCHER IN THE " +
    "GULF OF OMAN AFTER IT TRIED TO RUN THE U.S. BLOCKADE OF IRANIAN PORTS. " +
    "IRAN SAID ITS COMMANDOS RETOOK TWO SEIZED TANKERS; THAT CLAIM WAS NOT CONFIRMED.",
    2, INK, 600);
  drawShipJet(cv, 660, 184, 324, 252);
  cv.hline(24, 444, 976, INK);

  // ---- Row 2, left: Zelensky on Trump and Putin.
  kicker(cv, 32, 472, "DIPLOMACY - UKRAINE", BLUE, 260);
  drawPara(cv, 32, 508, "ZELENSKY CALLS TRUMP'S 'FRIENDSHIP' WITH PUTIN 'STRANGE'", 2, INK, 290);
  drawPara(cv, 32, 570,
    "TRUMP SAID HE WANTS A DEAL, NOT A FEUD, AND WOULD WELCOME PUTIN AT " +
    "NEXT MONTH'S G20 SUMMIT IN FLORIDA.", 2, INK, 290);
  drawFlags(cv, 338, 506, 160, 120);
  // ---- Row 2, right: drone attack in Kuwait.
  kicker(cv, 526, 472, "MIDDLE EAST - KUWAIT", RED, 260);
  drawPara(cv, 526, 508, "DRONE ATTACK IN KUWAIT KILLS TWO ITALIANS", 2, INK, 290);
  drawPara(cv, 526, 562,
    "A MISSILE AND DRONE ATTACK HIT A FACILITY IN KUWAIT, KILLING TWO " +
    "ITALIAN CONTRACTORS. KUWAIT BLAMED IRAN; TEHRAN DENIED IT.", 2, INK, 290);
  drawDrone(cv, 832, 506, 160, 170);
  cv.vline(512, 456, 224, INK);
  cv.hline(24, 684, 976, INK);

  // ---- Row 3: three stories, text left, picture right.
  // Canada.
  kicker(cv, 32, 700, "CANADA - LAW", TEAL, 170);
  let hy = drawPara(cv, 32, 734, "TOP COURT UPHOLDS QUEBEC'S BILL 21", 2, INK, 192);
  let y = drawPara(cv, 32, hy + 8,
    "QUEBEC'S LAW BARS MANY PUBLIC WORKERS FROM WEARING RELIGIOUS SYMBOLS AT WORK.",
    2, INK, 192, 16);
  cv.rect(32, y + 8, 192, 26, TEAL);
  drawText(cv, 42, y + 14, "6 OF 7 JUDGES", 2, WHITE);
  drawCourt(cv, 236, 730, 104, 190);
  // Congo Ebola.
  kicker(cv, 364, 700, "AFRICA - HEALTH", GREEN, 200);
  hy = drawPara(cv, 364, 734, "CONGO EBOLA CASES PASS 12,000", 2, INK, 192);
  y = drawPara(cv, 364, hy + 8,
    "EBOLA HAS PASSED 12,000 CASES IN CONGO, THE SECOND-LARGEST OUTBREAK ON RECORD.",
    2, INK, 192, 16);
  cv.rect(364, y + 8, 192, 26, GREEN);
  drawText(cv, 374, y + 14, "5,904 DEATHS", 2, WHITE);
  drawVirus(cv, 568, 730, 104, 190);
  // ECB.
  kicker(cv, 696, 700, "EUROPE - ECONOMY", NAVY, 220);
  hy = drawPara(cv, 696, 734, "EU PICKS DE COS AS NEXT ECB CHIEF", 2, INK, 192);
  y = drawPara(cv, 696, hy + 8,
    "EU LEADERS CHOSE SPAIN'S PABLO HERNANDEZ DE COS TO SUCCEED CHRISTINE LAGARDE.",
    2, INK, 192, 16);
  cv.rect(696, y + 8, 192, 26, NAVY);
  drawText(cv, 706, y + 14, "FROM 8 FEB 2027", 2, WHITE);
  drawBank(cv, 900, 730, 104, 190);
  cv.vline(350, 696, 224, INK);
  cv.vline(682, 696, 224, INK);
  cv.hline(24, 924, 976, INK);

  // ---- Foot strip: Thanksgiving storm, then sources.
  drawStorm(cv, 28, 934, 56);
  drawPara(cv, 100, 936,
    "WINTER STORM SNARLS THANKSGIVING TRAVEL: ABOUT 400 FLIGHTS CANCELLED, " +
    "1,200 DELAYED IN THE U.S.", 2, INK, 884);
  drawText(cv, 100, 982,
    "SOURCES: U.S. CENTRAL COMMAND - BBC - REUTERS - CANADIAN PRESS - WHO - " +
    "EUROPEAN COUNCIL - FLIGHTAWARE", 1, GREY);
}

// --------------------------------------------------------------------- main
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const cv = new Canvas();
  drawFrontPage(cv);
  const png = encodePng(cv);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
