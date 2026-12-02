// Draws QuickClip's launcher icons (no packages): a dark rounded tile with a green symbol for each double-click file.
// Writes .ico files (16, 24, 32, 48, 64 px as bitmaps, 256 px as PNG) to powershell/files/icons, plus 256 px PNG previews.
// Usage (repo root): node scripts/make-icons.mjs [previewDir]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'powershell', 'files', 'icons');
const previewDir = process.argv[2] || '';
const BG = [16, 22, 16], EDGE = [40, 200, 70], FG = [60, 255, 60];

// ---- shapes in a 0..1 square; each returns true when (x, y) is inside
const len = (x, y) => Math.hypot(x, y);
const seg = (ax, ay, bx, by, w) => (x, y) => { // a thick line with round ends
  const vx = bx - ax, vy = by - ay; const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  return len(x - ax - vx * t, y - ay - vy * t) <= w / 2;
};
const circle = (cx, cy, r) => (x, y) => len(x - cx, y - cy) <= r;
const ring = (cx, cy, r, w) => (x, y) => Math.abs(len(x - cx, y - cy) - r) <= w / 2;
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const tri = (ax, ay, bx, by, cx, cy) => (x, y) => { // inside a triangle
  const s = (px, py, qx, qy) => (x - qx) * (py - qy) - (px - qx) * (y - qy);
  const d1 = s(ax, ay, bx, by), d2 = s(bx, by, cx, cy), d3 = s(cx, cy, ax, ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};
const any = (...fs) => (x, y) => fs.some((f) => f(x, y));
const minus = (a, b) => (x, y) => a(x, y) && !b(x, y);
const W = 0.085; // stroke width

const ICONS = {
  // Setup: an arrow down into a tray (install)
  setup: any(seg(0.5, 0.22, 0.5, 0.58, W), seg(0.34, 0.44, 0.5, 0.6, W), seg(0.66, 0.44, 0.5, 0.6, W),
    seg(0.24, 0.62, 0.24, 0.76, W), seg(0.24, 0.76, 0.76, 0.76, W), seg(0.76, 0.76, 0.76, 0.62, W)),
  // Customise: three sliders with knobs
  customise: any(seg(0.24, 0.3, 0.76, 0.3, W * 0.7), seg(0.24, 0.5, 0.76, 0.5, W * 0.7), seg(0.24, 0.7, 0.76, 0.7, W * 0.7),
    circle(0.38, 0.3, 0.075), circle(0.62, 0.5, 0.075), circle(0.45, 0.7, 0.075)),
  // Add an agent: a person with a plus
  'add-agent': any(circle(0.42, 0.36, 0.11), minus(circle(0.42, 0.78, 0.22), rect(0, 0.78, 1, 1)),
    seg(0.73, 0.28, 0.73, 0.52, W), seg(0.61, 0.4, 0.85, 0.4, W)),
  // Start Paperclip: a play triangle in a ring
  start: any(ring(0.5, 0.5, 0.3, W * 0.8), tri(0.43, 0.35, 0.43, 0.65, 0.67, 0.5)),
  // Paperclip Terminal: >_
  terminal: any(seg(0.26, 0.34, 0.44, 0.5, W), seg(0.44, 0.5, 0.26, 0.66, W), seg(0.52, 0.68, 0.74, 0.68, W)),
  // Uninstall: a bin
  uninstall: any(seg(0.26, 0.3, 0.74, 0.3, W), seg(0.42, 0.22, 0.58, 0.22, W * 0.8),
    minus(rect(0.31, 0.36, 0.69, 0.78), rect(0.31 + W, 0.36, 0.69 - W, 0.78 - W)),
    seg(0.44, 0.45, 0.44, 0.63, W * 0.6), seg(0.56, 0.45, 0.56, 0.63, W * 0.6)),
};

// The tile: rounded square, dark fill, green edge.
const roundSq = (inset) => (x, y) => { const h = 0.5 - 0.02 - inset, r = 0.2 - inset; const dx = Math.max(0, Math.abs(x - 0.5) - (h - r)), dy = Math.max(0, Math.abs(y - 0.5) - (h - r)); return len(dx, dy) <= r; };
const tileIn = roundSq(0), innerIn = roundSq(0.035);

// -> RGBA, n x n, 4x4 supersampled
function render(symbol, n) {
  const px = Buffer.alloc(n * n * 4); const S = 4;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let r = 0, g = 0, b = 0, hits = 0;
    for (let sj = 0; sj < S; sj++) for (let si = 0; si < S; si++) {
      const x = (i + (si + 0.5) / S) / n, y = (j + (sj + 0.5) / S) / n;
      if (!tileIn(x, y)) continue;
      const c = symbol(x, y) ? FG : innerIn(x, y) ? BG : EDGE;
      r += c[0]; g += c[1]; b += c[2]; hits++;
    }
    const o = (j * n + i) * 4;
    if (hits) { px[o] = r / hits; px[o + 1] = g / hits; px[o + 2] = b / hits; px[o + 3] = Math.round((255 * hits) / (S * S)); }
  }
  return px;
}

// ---- PNG (for the 256 px entry and previews)
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const v of buf) c = CRC[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(rgba, n) {
  const chunk = (type, data) => { const t = Buffer.from(type); const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((n * 4 + 1) * n);
  for (let j = 0; j < n; j++) rgba.copy(raw, j * (n * 4 + 1) + 1, j * n * 4, (j + 1) * n * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// ---- BMP entry for an .ico (32-bit BGRA, bottom-up, plus an empty AND mask)
function dib(rgba, n) {
  const h = Buffer.alloc(40); h.writeUInt32LE(40, 0); h.writeInt32LE(n, 4); h.writeInt32LE(n * 2, 8); h.writeUInt16LE(1, 12); h.writeUInt16LE(32, 14);
  const pix = Buffer.alloc(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const s = (j * n + i) * 4, d = ((n - 1 - j) * n + i) * 4; pix[d] = rgba[s + 2]; pix[d + 1] = rgba[s + 1]; pix[d + 2] = rgba[s]; pix[d + 3] = rgba[s + 3]; }
  return Buffer.concat([h, pix, Buffer.alloc(Math.ceil(n / 32) * 4 * n)]);
}
function ico(symbol) {
  const sizes = [16, 24, 32, 48, 64, 256];
  const images = sizes.map((n) => (n === 256 ? png(render(symbol, n), n) : dib(render(symbol, n), n)));
  const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length; const dir = [];
  sizes.forEach((n, i) => { const e = Buffer.alloc(16); e[0] = n === 256 ? 0 : n; e[1] = n === 256 ? 0 : n; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(images[i].length, 8); e.writeUInt32LE(offset, 12); offset += images[i].length; dir.push(e); });
  return Buffer.concat([head, ...dir, ...images]);
}

fs.mkdirSync(outDir, { recursive: true });
for (const [name, symbol] of Object.entries(ICONS)) {
  fs.writeFileSync(path.join(outDir, `${name}.ico`), ico(symbol));
  if (previewDir) { fs.mkdirSync(previewDir, { recursive: true }); fs.writeFileSync(path.join(previewDir, `${name}.png`), png(render(symbol, 256), 256)); }
  console.log(`${name}.ico`);
}
