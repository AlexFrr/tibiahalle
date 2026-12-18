// Tibia 10.98 Dat/Spr-Leser + Zeichenfunktionen
export const TILE = 32;

const ATTR_U16 = new Set([0, 8, 9, 26, 29, 30, 33, 35]);
const ATTR_2U16 = new Set([22, 25]);
const ATTR_NAMES = { 0: 'ground', 1: 'groundBorder', 2: 'onBottom', 3: 'onTop', 4: 'container', 5: 'stackable', 6: 'forceUse', 7: 'multiUse', 8: 'writable', 9: 'writableOnce', 10: 'fluidContainer', 11: 'splash', 12: 'notWalkable', 13: 'notMoveable', 14: 'blockProjectile', 15: 'notPathable', 16: 'noMoveAnimation', 17: 'pickupable', 18: 'hangable', 19: 'hookSouth', 20: 'hookEast', 21: 'rotateable', 22: 'light', 23: 'dontHide', 24: 'translucent', 25: 'displacement', 26: 'elevation', 27: 'lyingCorpse', 28: 'animateAlways', 29: 'minimapColor', 30: 'lensHelp', 31: 'fullGround', 32: 'look', 33: 'cloth', 34: 'market', 35: 'defaultAction', 36: 'wrapable', 37: 'unwrapable', 38: 'topEffect', 254: 'usable' };

export function parseDat(buf) {
  const d = new DataView(buf); const u8a = new Uint8Array(buf); let o = 4;
  const counts = [d.getUint16(o, true), d.getUint16(o + 2, true), d.getUint16(o + 4, true), d.getUint16(o + 6, true)]; o += 8;
  const cats = { item: new Map(), outfit: new Map(), effect: new Map(), missile: new Map() };
  const u8 = () => u8a[o++];
  const u16 = () => { const v = d.getUint16(o, true); o += 2; return v; };
  const u32 = () => { const v = d.getUint32(o, true); o += 4; return v; };
  const defs = [['item', 100, counts[0]], ['outfit', 1, counts[1]], ['effect', 1, counts[2]], ['missile', 1, counts[3]]];
  for (const [cat, first, last] of defs) {
    for (let id = first; id <= last; id++) {
      const a = {};
      for (;;) {
        const k = u8(); if (k === 0xff) break;
        const n = ATTR_NAMES[k];
        if (ATTR_U16.has(k)) a[n] = u16();
        else if (ATTR_2U16.has(k)) a[n] = [u16(), u16()];
        else if (k === 34) { u16(); u16(); u16(); const ln = u16(); o += ln; u16(); u16(); a.market = true; }
        else a[n] = true;
      }
      const groups = [];
      const ng = cat === 'outfit' ? u8() : 1;
      for (let g = 0; g < ng; g++) {
        const type = cat === 'outfit' ? u8() : 0;
        const w = u8(), h = u8(); if (w > 1 || h > 1) u8();
        const layers = u8(), px = u8(), py = u8(), pz = u8(), frames = u8();
        let durs = null;
        if (frames > 1) { u8(); u32(); u8(); durs = []; for (let f = 0; f < frames; f++) { const mn = u32(); u32(); durs.push(Math.max(mn, 50)); } }
        const n = w * h * layers * px * py * pz * frames;
        const spr = new Uint32Array(n); for (let i = 0; i < n; i++) spr[i] = u32();
        groups.push({ type, w, h, layers, px, py, pz, frames, durs, spr, total: durs ? durs.reduce((s, v) => s + v, 0) : 0 });
      }
      cats[cat].set(id, { id, a, groups });
    }
  }
  return cats;
}

export class SprFile {
  constructor(buf) { this.buf = buf; this.d = new DataView(buf); this.u8 = new Uint8Array(buf); this.count = this.d.getUint32(4, true); this.cache = new Map(); }
  canvas(id) {
    let c = this.cache.get(id); if (c !== undefined) return c;
    c = null;
    if (id > 0 && id <= this.count) {
      const off = this.d.getUint32(8 + (id - 1) * 4, true);
      if (off) {
        let o = off + 3; const size = this.d.getUint16(o, true); o += 2; const end = o + size;
        const img = new ImageData(32, 32); const px = img.data; let p = 0;
        while (o < end) {
          const tr = this.d.getUint16(o, true), col = this.d.getUint16(o + 2, true); o += 4; p += tr;
          for (let i = 0; i < col; i++, p++) { const q = p * 4; px[q] = this.u8[o++]; px[q + 1] = this.u8[o++]; px[q + 2] = this.u8[o++]; px[q + 3] = 255; }
        }
        c = document.createElement('canvas'); c.width = c.height = 32; c.getContext('2d').putImageData(img, 0, 0);
        c._img = img;
      }
    }
    this.cache.set(id, c); return c;
  }
}

// Outfit-Farben (Tibia HSI-Tabelle)
export function outfitColor(color) {
  const SI = 7, HS = 19; if (color >= HS * SI) color = 0;
  let l1 = 0, l2 = 0, l3 = 0;
  if (color % HS !== 0) {
    l1 = (color % HS) / 18;
    [l2, l3] = [[0.25, 1], [0.25, 0.75], [0.5, 0.75], [0.667, 0.75], [1, 1], [1, 0.75], [1, 0.5]][Math.floor(color / HS)];
  } else { l3 = 1 - color / HS / SI; }
  if (l3 === 0) return [0, 0, 0];
  if (l2 === 0) { const v = Math.round(l3 * 255); return [v, v, v]; }
  let r = 0, g = 0, b = 0;
  if (l1 < 1 / 6) { r = l3; b = l3 * (1 - l2); g = b + (l3 - b) * 6 * l1; }
  else if (l1 < 2 / 6) { g = l3; b = l3 * (1 - l2); r = g - (l3 - b) * (6 * l1 - 1); }
  else if (l1 < 3 / 6) { g = l3; r = l3 * (1 - l2); b = r + (l3 - r) * (6 * l1 - 2); }
  else if (l1 < 4 / 6) { b = l3; r = l3 * (1 - l2); g = b - (l3 - r) * (6 * l1 - 3); }
  else if (l1 < 5 / 6) { b = l3; g = l3 * (1 - l2); r = g + (l3 - g) * (6 * l1 - 4); }
  else { r = l3; g = l3 * (1 - l2); b = r - (l3 - g) * (6 * l1 - 5); }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export class Things {
  constructor(dat, spr) { this.dat = dat; this.spr = spr; this.custom = new Map(); this.outfitCache = new Map(); this.modern = null; this.modernT = new Map(); }
  item(id) { if (id >= 400000) return this.modernThing('item', id - 400000); return this.custom.get(id) || this.dat.item.get(id); }
  // newer Tibia appearances (from the installed client or the host), see modern/assets.js
  modernThing(kind, id) {
    const key = kind + id; let t = this.modernT.get(key); if (t) return t; if (!this.modern) return null;
    const a = this.modern.appearance(kind, id); if (!a) return null;
    t = { id, a: a.flags, modern: true, groups: a.groups.map(g => ({ ...g, modern: true, durs: Array(g.frames).fill(kind === 'item' ? 500 : 120), total: g.frames * (kind === 'item' ? 500 : 120) })) };
    if (kind === 'item' && a.name && window._names && !window._names[400000 + id]) window._names[400000 + id] = a.name;
    this.modernT.set(key, t); return t;
  }
  outfitThing(type) { return this.dat.outfit.get(type) || this.modernThing('outfit', type); }
  sc(g, sid) { return g.modern ? this.modern.sprite(sid) : this.spr.canvas(sid); }
  attr(id) { const t = this.item(id); return t ? t.a : {}; }
  addCustom(id, a, drawFn) { // eigene Items (z.B. HD-Figuren)
    const c = document.createElement('canvas'); c.width = c.height = 32; drawFn(c.getContext('2d'));
    this.custom.set(id, { id, a, custom: c, groups: [{ w: 1, h: 1, layers: 1, px: 1, py: 1, pz: 1, frames: 1, spr: [] }] });
  }
  frameAt(g, t, phase = 0) {
    if (g.frames <= 1) return 0;
    let m = (t + phase) % g.total; for (let f = 0; f < g.frames; f++) { m -= g.durs[f]; if (m < 0) return f; } return 0;
  }
  // Item zeichnen: (sx,sy) = linke obere Ecke des Ankerfelds; Sprite wächst nach links/oben
  drawItem(ctx, id, sx, sy, x, y, count, time) {
    const t = this.item(id); if (!t) return;
    if (t.custom) { ctx.drawImage(t.custom, sx, sy); return; }
    const g = t.groups[0];
    let px = x % g.px, py = y % g.py; const pz = 0;
    if (t.a.stackable && g.px * g.py === 8) { const c = count || 1; const i = c <= 1 ? 0 : c === 2 ? 1 : c === 3 ? 2 : c === 4 ? 3 : c < 10 ? 4 : c < 25 ? 5 : c < 50 ? 6 : 7; px = i % 4; py = i >> 2; }
    const f = this.frameAt(g, time, (x * 7 + y * 13) * 37);
    const dx = t.a.displacement ? t.a.displacement[0] : 0, dy = t.a.displacement ? t.a.displacement[1] : 0;
    for (let L = 0; L < g.layers; L++) {
      if (L > 0 && g.layers > 1) break; // zweite Ebene nur bei Outfits
      for (let hy = 0; hy < g.h; hy++) for (let wx = 0; wx < g.w; wx++) {
        const idx = (((((f * g.pz + pz) * g.py + py) * g.px + px) * g.layers + L) * g.h + hy) * g.w + wx;
        const c = this.sc(g, g.spr[idx]); if (c) ctx.drawImage(c, sx - wx * 32 - dx - (c.width - 32), sy - hy * 32 - dy - (c.height - 32));
      }
    }
  }
  drawEffect(ctx, id, sx, sy, frame) {
    const t = this.dat.effect.get(id); if (!t) return false;
    const g = t.groups[0]; if (frame >= g.frames) return false;
    for (let hy = 0; hy < g.h; hy++) for (let wx = 0; wx < g.w; wx++) {
      const idx = ((frame * g.pz * g.py * g.px * g.layers) * g.h + hy) * g.w + wx;
      const c = this.spr.canvas(g.spr[idx]); if (c) ctx.drawImage(c, sx - wx * 32, sy - hy * 32);
    }
    return true;
  }
  effectFrames(id) { const t = this.dat.effect.get(id); return t ? t.groups[0].frames : 0; }
  // Outfit picture (colored) for direction/frame, optional mount; cached
  outfitCanvas(o, dir, walking, frame) {
    const t = this.outfitThing(o.type); if (!t) return null;
    const mt = o.mount ? this.outfitThing(o.mount) : null;
    const g = (walking && t.groups[1]) ? t.groups[1] : t.groups[0];
    const fr = frame % g.frames;
    const key = `${o.type}|${o.head}|${o.body}|${o.legs}|${o.feet}|${o.addons}|${o.mount || 0}|${dir}|${walking ? 1 : 0}|${fr}`;
    let c = this.outfitCache.get(key); if (c) return c;
    const size = gg => { if (!gg.modern) return [gg.w * 32, gg.h * 32]; const c = this.sc(gg, gg.spr[0]); return c ? [c.width, c.height] : null; };
    const s0 = size(g); if (!s0) return null; let [W, H] = s0; let mg = null;
    if (mt) { mg = (walking && mt.groups[1]) ? mt.groups[1] : mt.groups[0]; const s1 = size(mg); if (!s1) return null; W = Math.max(W, s1[0]); H = Math.max(H, s1[1]); }
    c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const z = mt && g.pz > 1 ? 1 : 0;
    if (mg) this._drawOutfitLayers(ctx, mg, dir, frame % mg.frames, 0, 1, null, W, H);
    const cols = [o.head, o.body, o.legs, o.feet].map(outfitColor);
    this._drawOutfitLayers(ctx, g, dir, fr, z, o.addons, cols, W, H);
    c._disp = (mt ? mt.a.displacement : t.a.displacement) || [8, 8];
    this.outfitCache.set(key, c);
    if (this.outfitCache.size > 4000) this.outfitCache.clear();
    return c;
  }
  _drawOutfitLayers(ctx, g, dir, fr, z, addons, cols, W, H) {
    const px = Math.min(dir, g.px - 1);
    for (let addon = 0; addon < g.py; addon++) {
      if (addon > 0 && !(addons & (1 << (addon - 1)))) continue;
      for (let hy = 0; hy < g.h; hy++) for (let wx = 0; wx < g.w; wx++) {
        const idx = (L) => (((((fr * g.pz + z) * g.py + addon) * g.px + px) * g.layers + L) * g.h + hy) * g.w + wx;
        const base = this.sc(g, g.spr[idx(0)]); if (!base) continue;
        const bw = base.width, bh = base.height; const dx = W - bw - wx * 32, dy = H - bh - hy * 32;
        if (g.layers > 1 && cols) {
          const tmpl = this.sc(g, g.spr[idx(1)]);
          if (tmpl && tmpl.width === bw && tmpl.height === bh) {
            const b = base._img.data, tp = tmpl._img.data; const out = new ImageData(bw, bh); const od = out.data;
            for (let i = 0; i < bw * bh * 4; i += 4) {
              if (!b[i + 3]) continue;
              let r = b[i], gg = b[i + 1], bb = b[i + 2];
              if (tp[i + 3]) {
                const tr = tp[i], tg = tp[i + 1], tb = tp[i + 2]; let col = null;
                if (tr && tg && !tb) col = cols[0]; else if (tr && !tg && !tb) col = cols[1]; else if (!tr && tg && !tb) col = cols[2]; else if (!tr && !tg && tb) col = cols[3];
                if (col) { r = r * col[0] / 255; gg = gg * col[1] / 255; bb = bb * col[2] / 255; }
              }
              od[i] = r; od[i + 1] = gg; od[i + 2] = bb; od[i + 3] = b[i + 3];
            }
            const tc = document.createElement('canvas'); tc.width = bw; tc.height = bh; tc.getContext('2d').putImageData(out, 0, 0);
            ctx.drawImage(tc, dx, dy); continue;
          }
        }
        ctx.drawImage(base, dx, dy);
      }
    }
  }
  // Item icon (32x32, for UI)
  itemIcon(id, count) {
    const key = 'i' + id + '|' + (count || 1); let c = this.outfitCache.get(key); if (c) return c;
    const t = this.item(id); c = document.createElement('canvas'); c.width = c.height = 32; const ctx = c.getContext('2d');
    if (t) {
      if (t.custom) ctx.drawImage(t.custom, 0, 0);
      else if (t.modern) { const g = t.groups[0]; const c0 = this.sc(g, g.spr[0]); if (!c0) return c; const tmp = document.createElement('canvas'); tmp.width = c0.width; tmp.height = c0.height; tmp.getContext('2d').drawImage(c0, 0, 0); if (c0.width > 32 || c0.height > 32) ctx.drawImage(tmp, 0, 0, 32, 32); else ctx.drawImage(tmp, 0, 0); }
      else { const g = t.groups[0]; const tmp = document.createElement('canvas'); tmp.width = g.w * 32; tmp.height = g.h * 32; this.drawItem(tmp.getContext('2d'), id, tmp.width - 32 + (t.a.displacement ? t.a.displacement[0] : 0), tmp.height - 32 + (t.a.displacement ? t.a.displacement[1] : 0), 0, 0, count, 0); if (g.w > 1 || g.h > 1) ctx.drawImage(tmp, 0, 0, 32, 32); else ctx.drawImage(tmp, 0, 0); }
    }
    this.outfitCache.set(key, c); return c;
  }
  walkFrames(type) { const t = this.outfitThing(type); if (!t) return 1; const g = t.groups[1] || t.groups[0]; return g.frames; }
}

export async function loadBinary(path) {
  if (window.require) { const fs = window.require('fs'); const p = window.require('path'); const full = (path.startsWith('data/') && window.DATA_DIR) ? p.join(window.DATA_DIR, path.slice(5)) : p.join(window.APP_DIR, path); const b = fs.readFileSync(full); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
  const r = await fetch(path); return await r.arrayBuffer();
}
export async function loadJSON(path) { return JSON.parse(new TextDecoder().decode(await loadBinary(path))); }
