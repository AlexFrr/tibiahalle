// Newer Tibia graphics (outfits, items) read from the official Tibia client installed on this PC
// (%LOCALAPPDATA%\Tibia\packages\Tibia\assets). Nothing of it is stored in the game or the repo.
// Players without the client receive the needed pictures from the host ("packs").
import { lzmaDecode } from './lzma.js';

export const MODERN_ITEM = 400000; // client item id = MODERN_ITEM + appearance id

// ---------- tiny protobuf reader ----------
function varint(b, p) { let r = 0, s = 0, x; do { x = b[p.i++]; r += (x & 0x7f) * Math.pow(2, s); s += 7; } while (x & 0x80); return r; }
function fields(b) {
  const out = []; const p = { i: 0 };
  while (p.i < b.length) {
    const k = varint(b, p); const f = Math.floor(k / 8), t = k & 7; let v;
    if (t === 0) v = varint(b, p); else if (t === 2) { const l = varint(b, p); v = b.subarray(p.i, p.i + l); p.i += l; } else if (t === 5) { v = b[p.i] | (b[p.i + 1] << 8) | (b[p.i + 2] << 16) | (b[p.i + 3] << 24); p.i += 4; } else if (t === 1) { p.i += 8; v = 0; } else throw new Error('pb wire ' + t);
    out.push([f, t, v]);
  }
  return out;
}
const grp = b => { const d = {}; for (const [f, t, v] of fields(b)) (d[f] = d[f] || []).push(v); return d; };
const packed = list => { const r = []; for (const v of list || []) { if (typeof v === 'number') r.push(v); else { const p = { i: 0 }; while (p.i < v.length) r.push(varint(v, p)); } } return r; };

function parseAppearance(raw) {
  const d = grp(raw); const a = { id: d[1][0], groups: [], flags: {} };
  for (const gb of d[2] || []) {
    const g = grp(gb); const si = grp(g[3][0]);
    const px = (si[1] || [1])[0], py = (si[2] || [1])[0], pz = (si[3] || [1])[0], layers = (si[4] || [1])[0];
    const spr = packed(si[5]); const per = px * py * pz * layers;
    a.groups.push({ type: (g[2] || [0])[0], px, py, pz, layers, frames: Math.max(1, Math.floor(spr.length / per)), spr, w: 1, h: 1 });
  }
  if (d[3]) {
    const fl = grp(d[3][0]); const f = a.flags;
    if (fl[1]) f.ground = 1; if (fl[2]) f.groundBorder = 1; if (fl[3]) f.onBottom = 1; if (fl[4]) f.onTop = 1; if (fl[6]) f.stackable = 1; if (fl[13]) f.notWalkable = 1; if (fl[14]) f.notMoveable = 1;
    if (fl[26]) { const s = grp(fl[26][0]); f.displacement = [(s[1] || [0])[0], (s[2] || [0])[0]]; }
    if (fl[27]) { const s = grp(fl[27][0]); f.elevation = (s[1] || [0])[0]; }
  }
  if (d[4]) a.name = new TextDecoder('latin1').decode(d[4][0]);
  return a;
}

const RECOLOR = { 990001: ['yellow', 'hue-rotate(55deg) saturate(1.6) brightness(1.25)'], 990002: ['green', 'hue-rotate(120deg) saturate(1.2)'], 990003: ['blue', 'hue-rotate(225deg) saturate(1.3) brightness(1.1)'] };
export class Modern {
  constructor() { this.local = false; this.raw = { item: new Map(), outfit: new Map() }; this.parsed = new Map(); this.sheets = []; this.sheetCache = new Map(); this.sprites = new Map(); this.packs = new Map(); this.waiting = new Set(); this.missing = new Set(); this.request = null; this.onLoaded = null; }
  static defaultDir() { try { const p = window.require('path'); const base = (window.require('process').env.LOCALAPPDATA) || ''; return p.join(base, 'Tibia', 'packages', 'Tibia', 'assets'); } catch (e) { return null; } }
  // ---- local client files ----
  tryLoadLocal(dir) {
    try {
      if (!window.require) return false; const fs = window.require('fs'), path = window.require('path');
      dir = dir || Modern.defaultDir(); if (!dir || !fs.existsSync(path.join(dir, 'catalog-content.json'))) return false;
      const cat = JSON.parse(fs.readFileSync(path.join(dir, 'catalog-content.json'), 'utf8'));
      const app = cat.find(c => c.type === 'appearances'); if (!app) return false;
      this.sheets = cat.filter(c => c.type === 'sprite').sort((a, b) => a.firstspriteid - b.firstspriteid);
      const buf = new Uint8Array(fs.readFileSync(path.join(dir, app.file)));
      for (const [f, t, v] of fields(buf)) {
        if (f !== 1 && f !== 2) continue; const p = { i: 0 }; varint(v, p); const id = varint(v, p); // first field = id
        (f === 1 ? this.raw.item : this.raw.outfit).set(id, v);
      }
      this.dir = dir; this.local = true; return true;
    } catch (e) { console.warn('modern assets:', e); return false; }
  }
  has(kind, id) { return this.packs.has(kind + id) || (this.local && this.raw[kind].has(id)); }
  appearance(kind, id) {
    const key = kind + id; if (this.parsed.has(key)) return this.parsed.get(key);
    if (kind === 'item' && RECOLOR[id]) { // coloured demon carpets: always built from the red one (never from an old/foreign pack)
      const b = this.appearance('item', 37363); if (!b) return null;
      const a = { ...b, id, name: RECOLOR[id][0] + ' demon carpet', groups: b.groups.map(g => ({ ...g, spr: [99000000 + (id - 990000)] })) }; this.parsed.set(key, a); return a; }
    let a = null;
    const p = this.packs.get(key);
    if (p && p.lazy) { p.lazy = false; p.loading = (p.atlas ? this.addAtlas(p.atlas, p.cells || {}) : this.addSprites(p.sprites)).then(() => { p.loading = null; this.parsed.delete(key); if (this.onLoaded) this.onLoaded(kind, id); }); return null; }
    if (p && p.loading) return null;
    if (p) a = p.a; else if (this.local) { const r = this.raw[kind].get(id); if (r) a = parseAppearance(r); } else this.ask(kind, id);
    if (a) this.parsed.set(key, a); return a;
  }
  ask(kind, id) { const key = kind + id; if (this.waiting.has(key) || this.missing.has(key) || !this.request) return; this.waiting.add(key); this.request(kind, id); }
  sheetOf(sid) { let lo = 0, hi = this.sheets.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1, s = this.sheets[m]; if (sid < s.firstspriteid) hi = m - 1; else if (sid > s.lastspriteid) lo = m + 1; else return s; } return null; }
  decodeSheet(s) {
    let c = this.sheetCache.get(s.file); if (c) return c;
    const fs = window.require('fs'), path = window.require('path');
    const b = new Uint8Array(fs.readFileSync(path.join(this.dir, s.file))); let i = 0; while (b[i] === 0) i++; i += 5; while (b[i] & 0x80) i++; i++;
    const lz = new Uint8Array(b.length - i); lz.set(b.subarray(i)); for (let k = 5; k < 13; k++) lz[k] = 0xFF;
    const bmp = lzmaDecode(lz, 600000); const dv = new DataView(bmp.buffer, bmp.byteOffset, bmp.byteLength);
    const off = dv.getUint32(10, true), W = dv.getInt32(18, true), Hs = dv.getInt32(22, true), bpp = dv.getUint16(28, true); const H = Math.abs(Hs);
    const img = new ImageData(W, H); const d = img.data; const rowB = Math.ceil(W * bpp / 32) * 4;
    for (let y = 0; y < H; y++) { const sy = Hs > 0 ? H - 1 - y : y; let p = off + sy * rowB; for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; const B = bmp[p], G = bmp[p + 1], R = bmp[p + 2], A = bpp === 32 ? bmp[p + 3] : 255; p += bpp / 8; if (R === 255 && G === 0 && B === 255) continue; d[o] = R; d[o + 1] = G; d[o + 2] = B; d[o + 3] = A; } }
    c = { img, type: s.spritetype }; this.sheetCache.set(s.file, c); if (this.sheetCache.size > 300) this.sheetCache.delete(this.sheetCache.keys().next().value);
    return c;
  }
  // canvas of one sprite (32..64 px), with ._img ImageData; null if not (yet) available
  sprite(sid) {
    if (sid > 99000000 && sid < 99000004) { const k = '_rc' + sid; if (this[k]) return this[k]; const base = this.sprite(230396); if (!base) return null;
      const c = document.createElement('canvas'); c.width = base.width; c.height = base.height; const x = c.getContext('2d'); x.filter = RECOLOR[990000 + sid - 99000000][1]; x.drawImage(base, 0, 0); this[k] = c; return c; }
    let c = this.sprites.get(sid); if (c !== undefined) return c;
    if (!this.local) return null;
    const s = this.sheetOf(sid); if (!s) { this.sprites.set(sid, null); return null; }
    const sh = this.decodeSheet(s); const [w, h] = [[32, 32], [32, 64], [64, 32], [64, 64]][s.spritetype] || [32, 32];
    const per = Math.floor(384 / w); const k = sid - s.firstspriteid; const x = (k % per) * w, y = Math.floor(k / per) * h;
    const id = new ImageData(w, h); for (let r = 0; r < h; r++) id.data.set(sh.img.data.subarray(((y + r) * 384 + x) * 4, ((y + r) * 384 + x + w) * 4), r * w * 4);
    c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(id, 0, 0); c._img = id;
    this.sprites.set(sid, c); return c;
  }
  // ---- packs: what the host sends to players without a local client ----
  // pack files: graphics extracted once (data/modern-pack.json next to Tibia.spr) + cache of packs received from hosts
  cachePath() { try { const path = window.require('path'), os = window.require('os'); return path.join(window.require('process').env.APPDATA || os.homedir(), 'TibiaHalle', 'modern-cache.json'); } catch (e) { return null; } }
  async loadPackFiles(dataDir) {
    if (!window.require) return 0; const fs = window.require('fs'), path = window.require('path'); let n = 0;
    let exeDir = null; try { exeDir = path.dirname(window.require('process').execPath); } catch (e) { }
    const files = []; for (const d of [dataDir, exeDir]) if (d) for (const f of ['modern-pack.json', 'modern-outfits.json']) files.push(path.join(d, f)); files.push(this.cachePath());
    for (const file of files) {
      try { if (!file || !fs.existsSync(file)) continue; const P = JSON.parse(fs.readFileSync(file, 'utf8'));
        for (const [kind, key] of [['item', 'items'], ['outfit', 'outfits']]) for (const [id, e] of Object.entries(P[key] || {})) { if (this.packs.has(kind + id)) continue; this.packs.set(kind + id, { kind, id: +id, a: e.a, atlas: e.atlas, cells: e.cells, sprites: e.sprites, lazy: true }); n++; } } catch (e) { console.warn('pack', file, e); }
    }
    return n;
  }
  saveToCache(p) {
    try { const fs = window.require('fs'), path = window.require('path'); const f = this.cachePath(); let P = { v: 1, items: {}, outfits: {} }; try { P = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { }
      P[p.kind === 'item' ? 'items' : 'outfits'][p.id] = p.atlas ? { a: p.a, atlas: p.atlas, cells: p.cells } : { a: p.a, sprites: p.sprites }; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(P)); } catch (e) { }
  }
  hasAny() { return this.local || this.packs.size > 0; }
  makePack(kind, id) {
    const pk = this.packs.get(kind + id); if (pk && (pk.atlas || (pk.sprites && Object.keys(pk.sprites).length))) return { kind, id, a: pk.a, atlas: pk.atlas, cells: pk.cells, sprites: pk.sprites };
    const a = this.appearance(kind, id); if (!a) return null;
    const sids = new Set(); for (const g of a.groups) for (const s of g.spr) sids.add(s);
    const sprites = {}; for (const s of sids) { const c = this.sprite(s); if (c) sprites[s] = c.toDataURL('image/png'); }
    return { kind, id, a, sprites };
  }
  addSprites(sprites) {
    return Promise.all(Object.entries(sprites || {}).map(([sid, url]) => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); c._img = x.getImageData(0, 0, c.width, c.height); this.sprites.set(+sid, c); res(); }; im.onerror = res; im.src = url; })));
  }
  addAtlas(atlas, cells) {
    return new Promise(res => { const im = new Image(); im.onload = () => { for (const [sid, [x, y, w, h]] of Object.entries(cells)) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(im, x, y, w, h, 0, 0, w, h); c._img = g.getImageData(0, 0, w, h); this.sprites.set(+sid, c); } res(); }; im.onerror = res; im.src = atlas; });
  }
  async receivePack(p, fromFile) {
    if (!p || !p.a) return; const key = p.kind + p.id;
    if (!fromFile && window.require && (p.atlas || (p.sprites && Object.keys(p.sprites).length))) this.saveToCache(p);
    if (p.atlas) await this.addAtlas(p.atlas, p.cells || {});
    await Promise.all(Object.entries(p.sprites || {}).map(([sid, url]) => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); c._img = x.getImageData(0, 0, c.width, c.height); this.sprites.set(+sid, c); res(); }; im.onerror = res; im.src = url; })));
    this.packs.set(key, { kind: p.kind, id: p.id, a: p.a, atlas: p.atlas, cells: p.cells, sprites: p.sprites }); this.parsed.delete(key); this.missing.delete(key); this.waiting.delete(key); if (this.onLoaded) this.onLoaded(p.kind, p.id);
  }
}
