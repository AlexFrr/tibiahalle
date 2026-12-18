// Bitmap fonts from OTClient (Tibia look). Glyphs: 16 per row, starting at char 32, cp1252.
const CP1252 = { 0x20AC: 128, 0x201A: 130, 0x0192: 131, 0x201E: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x02C6: 136, 0x2030: 137, 0x0160: 138, 0x2039: 139, 0x0152: 140, 0x017D: 142, 0x2018: 145, 0x2019: 146, 0x201C: 147, 0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x02DC: 152, 0x2122: 153, 0x0161: 154, 0x203A: 155, 0x0153: 156, 0x017E: 158, 0x0178: 159 };

export class BitmapFont {
  constructor(img, { glyph = 16, height = 16, yOffset = 0, spacingX = 0, spaceWidth = 4, outline = false } = {}) {
    this.img = img; this.g = glyph; this.h = height; this.yOff = yOffset; this.sx = spacingX; this.space = spaceWidth; this.cache = new Map(); this.textCache = new Map();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, img.width, img.height).data; this.widths = new Array(256).fill(0);
    const perRow = Math.floor(img.width / glyph);
    for (let ch = 32; ch < 256; ch++) {
      const i = ch - 32, gx = (i % perRow) * glyph, gy = Math.floor(i / perRow) * glyph; let w = 0;
      for (let x = glyph - 1; x >= 0 && !w; x--) for (let y = 0; y < glyph; y++) if (d[((gy + y) * img.width + gx + x) * 4 + 3] > 0) { w = x + 1; break; }
      this.widths[ch] = ch === 32 ? spaceWidth : w;
    }
    this.perRow = perRow;
  }
  code(c) { const k = c.charCodeAt(0); if (k < 256) return k; return CP1252[k] || 63; }
  measure(text) { let w = 0; for (const c of text) w += this.widths[this.code(c)] + this.sx; return Math.max(0, w - this.sx); }
  tinted(color) {
    let c = this.cache.get(color); if (c) return c;
    c = document.createElement('canvas'); c.width = this.img.width; c.height = this.img.height; const ctx = c.getContext('2d');
    ctx.drawImage(this.img, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = color; ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(this.img, 0, 0);
    this.cache.set(color, c); return c;
  }
  // Ein Text als fertiges Canvas (gecacht)
  render(text, color) {
    const key = color + '|' + text; let c = this.textCache.get(key); if (c) return c;
    const w = Math.max(1, this.measure(text)); c = document.createElement('canvas'); c.width = w + 2; c.height = this.g; const ctx = c.getContext('2d');
    const src = this.tinted(color); let x = 0;
    for (const ch of text) { const k = this.code(ch); if (k >= 32) { const i = k - 32; ctx.drawImage(src, (i % this.perRow) * this.g, Math.floor(i / this.perRow) * this.g, this.g, this.g, x, 0, this.g, this.g); } x += this.widths[k] + this.sx; }
    if (this.textCache.size > 600) this.textCache.clear();
    this.textCache.set(key, c); return c;
  }
  // align: 'center' | 'left'; y = top
  draw(ctx, text, x, y, color, align = 'center', scale = 1) {
    const c = this.render(text, color); const w = c.width * scale;
    const dx = Math.round(align === 'center' ? x - (c.width - 2) * scale / 2 : x);
    ctx.drawImage(c, dx, Math.round(y + this.yOff * scale), w, c.height * scale);
  }
}
export function loadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
