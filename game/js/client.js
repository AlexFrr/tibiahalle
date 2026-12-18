// Client: rendering, input, prediction of own movement, drag & drop (map, inventory, creative)
import { TILE } from './tibia.js';
import { DXY, lookDir, findPath } from './world.js';
import { STEP_MS, GAME_STEP_MS } from './host.js';

export const VIEW_W = 15, VIEW_H = 11;
const KEYDIR = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, // like Tibia: letters always go to the chat
  Numpad8: 0, Numpad6: 1, Numpad2: 2, Numpad4: 3, Numpad9: 4, Numpad3: 5, Numpad1: 6, Numpad7: 7 };
const TEXT_LIFE = 3000;

export class Client {
  constructor({ canvas, things, names, world, send, ui, font, extra }) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.things = things; this.names = names; this.world = world; this.send = send; this.ui = ui; this.font = font; this.extra = extra;
    this.off = document.createElement('canvas'); this.off.width = (VIEW_W + 2) * TILE; this.off.height = (VIEW_H + 2) * TILE; this.octx = this.off.getContext('2d');
    this.me = null; this.seq = 0; this.pending = new Set(); this.keys = new Set(); this.keyOrder = []; this.path = []; this.effects = []; this.texts = []; this.status = null;
    this.drag = null; this.hover = null; this.mouse = null; this.inv = null; this.fps = 0; this._fc = 0; this._ft = performance.now();
    this.listeners = { tile: [] };
    this.bindInput();
    const loop = () => { requestAnimationFrame(loop); try { this.tick(); this.render(); } catch (e) { console.error(e); if (!this._errShown) { this._errShown = true; this.ui.chat('Render error: ' + e.message, '#ff4040'); } } };
    requestAnimationFrame(loop);
  }
  get my() { return this.world.creatures.get(this.me); }
  onTileChange(fn) { this.listeners.tile.push(fn); }
  tileChanged(x, y) { for (const f of this.listeners.tile) f(x, y); }
  // ---------- messages from the host ----------
  onOp(op) {
    switch (op.t) {
      case 'snap': window._gotSnap = true; this.world.loadSnapshot(op.s); this.me = op.you; this.pending.clear(); this.path = []; this.ui.onSnapshot && this.ui.onSnapshot(); break;
      case 'step':
        if (op.id === this.me && op.seq !== undefined && this.pending.has(op.seq)) { this.pending.delete(op.seq); break; }
        this.world.apply(op); break;
      case 'pos':
        if (op.id === this.me) { this.pending.clear(); if (!op.seq) this.path = []; }
        this.world.apply(op); break;
      case 'fx': this.effects.push({ x: op.x, y: op.y, e: op.e, start: performance.now() }); if (this.effects.length > 60) this.effects.shift(); break;
      case 'say': this.addText(op); if (op.name) this.ui.chat(op.name + ': ' + op.text, '#ffff00'); else this.ui.chat(op.text, op.color); break;
      case 'msg': this.status = { text: op.text, color: op.color, until: performance.now() + 3500 }; this.ui.chat(op.text, op.color); break;
      case 'assetpart': if (this.things.modern) { const P = (this._assetParts = this._assetParts || {}); const e = P[op.key] = P[op.key] || []; e[op.i] = op.s; if (e.filter(x => x !== undefined).length === op.n) { delete P[op.key]; try { this.things.modern.receivePack(JSON.parse(e.join(''))); } catch (x) { console.warn(x); } } } break;
      case 'asset': if (this.things.modern && op.miss) { this.things.modern.waiting.delete(op.key); this.things.modern.missing.add(op.key); } break;
      case 'hostupdate': window._hostUpdating = true; this.ui.chat('The host is installing update v' + op.v + ' – you will be reconnected automatically.', '#e8c86a'); break;
      case 'kick':
        if (op.reconnect) { if (!window._hostUpdating) { window._hostUpdating = true; this.ui.chat(op.text, '#e8c86a'); setTimeout(() => window._restartForUpdate && window._restartForUpdate(), 12000); } break; }
        if (/Version mismatch: host has v(\d+), you have v(\d+)/.test(op.text) && +RegExp.$1 > +RegExp.$2 && window._restartForUpdate) { this.ui.chat('The host already has v' + RegExp.$1 + ' – updating and reconnecting automatically…', '#e8c86a'); window._hostUpdating = true; setTimeout(window._restartForUpdate, 1000); break; }
        this.ui.chat(op.text, '#ff4040'); this.ui.alert && this.ui.alert(op.text); break;
      case 'renamed': this.ui.onRenamed && this.ui.onRenamed(op.name); break;
      case 'inv': this.inv = op.inv; this.ui.onInventory && this.ui.onInventory(this.inv); break;
      case 'game': this.ui.onGameState && this.ui.onGameState(op); break;
      default: this.world.apply(op);
    }
    if (op.x !== undefined && ['mv', 'add', 'rm', 'tf', 'tile', 'cnt'].includes(op.t)) { this.tileChanged(op.x, op.y); if (op.t === 'mv') this.tileChanged(op.fx, op.fy); }
    if (['join', 'leave', 'outfit', 'admin', 'setting', 'snap'].includes(op.t)) this.ui.onPlayers && this.ui.onPlayers();
  }
  addText(op) {
    const lines = []; const words = String(op.text).split(' '); let cur = '';
    for (const w of words) { if ((cur + ' ' + w).trim().length > 34) { if (cur.trim()) lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }
    if (cur.trim()) lines.push(cur.trim());
    this.texts.push({ x: op.x, y: op.y, name: op.name || null, lines: lines.slice(0, 8), color: op.color || '#ffff00', start: performance.now(), dur: TEXT_LIFE + String(op.text).length * 50 });
    if (this.texts.length > 30) this.texts.shift();
  }
  // ---------- own movement ----------
  canStepNow() { const c = this.my; if (!c) return false; const w = c.walk; if (!w) return true; return performance.now() >= w.start + w.dur - 8; }
  stepDur(d) { const sp = this.my && this.my.spd; const base = sp ? GAME_STEP_MS * sp : (this.world.settings.stepMs || STEP_MS); return d < 4 ? base : Math.round(base * (this.world.settings.diagonalFactor || 1.5)); }
  tryStep(d) {
    const c = this.my; if (!c) return false;
    if (c.auto) { if (d < 4 && d !== this._lastSteer) { this._lastSteer = d; this.send({ r: 'steer', dir: d }); } return true; }
    if (c.frozen) return false;
    if (!this.canStepNow()) return false;
    const nx = c.x + DXY[d][0], ny = c.y + DXY[d][1];
    const s = ++this.seq;
    if (this.world.walkable(nx, ny, this.me)) {
      this.world.apply({ t: 'step', id: this.me, x: nx, y: ny, dir: lookDir(d), dur: this.stepDur(d) }); this.pending.add(s);
      if (this.pending.size > 20) this.pending.clear();
    } else { c.dir = lookDir(d); this.path = []; }
    this.send({ r: 'step', dir: d, seq: s }); return true;
  }
  currentKeyDir() { for (let i = this.keyOrder.length - 1; i >= 0; i--) { const k = this.keyOrder[i]; const d = KEYDIR[k]; if (d !== undefined && this.keys.has(k)) return d; } return -1; }
  tick() {
    const now = performance.now(); this._fc++; if (now - this._ft > 1000) { this.fps = this._fc; this._fc = 0; this._ft = now; }
    if (!this.my || this.ui.isTyping()) return;
    const d = this.currentKeyDir();
    if (d < 0) this._lastSteer = -1;
    if (d >= 0) {
      this.path = [];
      if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) { if (d < 4 && this.my.dir !== d && !this.my.walk) { this.my.dir = d; this.send({ r: 'turn', dir: d }); } }
      else this.tryStep(d);
      return;
    }
    if (this.path.length && this.canStepNow()) {
      const dd = this.path.shift(); const c = this.my; const nx = c.x + DXY[dd][0], ny = c.y + DXY[dd][1];
      if (!this.world.walkable(nx, ny, this.me)) { const t = this.pathTarget; this.path = []; if (t && !this._retried) { this._retried = true; this.walkTo(t[0], t[1], true); } return; }
      this._retried = false; this.tryStep(dd);
    }
  }
  walkTo(x, y, retry) {
    const c = this.my; if (!c) return; if (c.x === x && c.y === y) return;
    const p = findPath(this.world, c.x, c.y, x, y, this.me, 6000); this.path = p || []; this.pathTarget = p ? [x, y] : null;
    if (!p && !retry) this.flash('There is no way.');
  }
  flash(text, color = '#ffffff') { this.status = { text, color, until: performance.now() + 2500 }; }
  // ---------- camera ----------
  creaturePos(c, now) {
    let x = c.x * TILE, y = c.y * TILE;
    if (c.walk) { const w = c.walk;
      if (now < w.start && w.prev) { const q = Math.max(0, Math.min(1, (now - w.prev.start) / w.prev.dur)); x = (w.prev.fx + (w.fx - w.prev.fx) * q) * TILE; y = (w.prev.fy + (w.fy - w.prev.fy) * q) * TILE; }
      else { const p = Math.max(0, (now - w.start) / w.dur); if (p >= 1) c.walk = null; else { x = (w.fx + (c.x - w.fx) * p) * TILE; y = (w.fy + (c.y - w.fy) * p) * TILE; } } }
    return [Math.round(x), Math.round(y)];
  }
  camera(now) { const c = this.my; if (!c) return [0, 0]; const [x, y] = this.creaturePos(c, now); return [x - Math.floor(VIEW_W / 2) * TILE, y - Math.floor(VIEW_H / 2) * TILE]; }
  layout() {
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight, dpr = window.devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(cw * dpr) || this.canvas.height !== Math.round(ch * dpr)) { this.canvas.width = Math.round(cw * dpr); this.canvas.height = Math.round(ch * dpr); }
    let s = Math.min(cw / (VIEW_W * TILE), ch / (VIEW_H * TILE));
    if (s >= 1) s = Math.max(1, Math.floor(s * 4) / 4);
    const vw = VIEW_W * TILE * s, vh = VIEW_H * TILE * s;
    return { s, ox: Math.round((cw - vw) / 2), oy: Math.round((ch - vh) / 2), dpr };
  }
  screenToTile(mx, my) { const L = this.layout(); const [cx, cy] = this.camera(performance.now()); const wx = (mx - L.ox) / L.s + cx, wy = (my - L.oy) / L.s + cy; return [Math.floor(wx / TILE), Math.floor(wy / TILE)]; }
  inView(mx, my) { const L = this.layout(); return mx >= L.ox && my >= L.oy && mx < L.ox + VIEW_W * TILE * L.s && my < L.oy + VIEW_H * TILE * L.s; }
  // ---------- drawing ----------
  render() {
    const now = performance.now(); const ctx = this.octx; const th = this.things;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, this.off.width, this.off.height);
    if (!this.my) return this.present(now);
    const [camx, camy] = this.camera(now);
    const ox = Math.round(-camx) + TILE, oy = Math.round(-camy) + TILE;
    const tx0 = Math.floor(camx / TILE) - 1, ty0 = Math.floor(camy / TILE) - 1;
    const byTile = new Map();
    for (const c of this.world.creatures.values()) {
      let k = c.x + ',' + c.y;
      if (c.walk && (now - c.walk.start) < c.walk.dur) k = Math.max(c.x, c.walk.fx) + ',' + Math.max(c.y, c.walk.fy); // draw on the bottom-right tile of the move so later floors never cover it
      (byTile.get(k) || byTile.set(k, []).get(k)).push(c);
    }
    this.nameTags = []; this.countLabels = [];
    const dragU = this.drag && this.drag.moved && this.drag.kind === 'map' && this.drag.item ? this.drag.item.u : -1;
    for (let y = ty0; y <= ty0 + VIEW_H + 3; y++) for (let x = tx0; x <= tx0 + VIEW_W + 3; x++) {
      const t = this.world.tile(x, y); const sx = x * TILE + ox, sy = y * TILE + oy;
      let elev = 0;
      if (t) {
        const order = [[], [], [], []];
        for (const it of t) { const a = th.attr(it.id); const k = a.ground || a.groundBorder ? 0 : a.onBottom ? 1 : a.onTop ? 3 : 2; order[k].push(it); }
        for (let k = 0; k < 3; k++) for (const it of order[k]) {
          if (it.u === dragU && (!it.n || it.n <= 1)) continue;
          th.drawItem(ctx, it.id, sx - elev, sy - elev, x, y, it.n, now);
          if (it.n > 1 && !it.fix && th.attr(it.id).stackable) this.countLabels.push([sx - elev, sy - elev, it.n]);
          elev = Math.min(24, elev + (th.attr(it.id).elevation || 0));
        }
        const cs = byTile.get(x + ',' + y); if (cs) for (const c of cs) this.drawCreature(ctx, c, now, ox, oy, elev);
        for (const it of order[3]) th.drawItem(ctx, it.id, sx, sy, x, y, it.n, now);
      } else { const cs = byTile.get(x + ',' + y); if (cs) for (const c of cs) this.drawCreature(ctx, c, now, ox, oy, 0); }
    }
    { const V = this.world.settings.reversiTurn; if (V && V.moves && this.ui.setting('showHints', true)) { const pulse = 0.65 + 0.3 * Math.sin(now / 250); ctx.save(); ctx.lineWidth = 2.5; ctx.strokeStyle = V.turn === 'White' ? `rgba(255,255,255,${pulse})` : `rgba(0,0,0,${pulse + 0.2})`; for (const [x, y] of V.moves) { ctx.beginPath(); ctx.arc(x * TILE + ox + 12, y * TILE + oy + 12, 6, 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); } }
    this.effects = this.effects.filter(e => { const f = Math.floor((now - e.start) / 100); return th.drawEffect(ctx, e.e, e.x * TILE + ox, e.y * TILE + oy, f); });
    if (this.mouse) { const r = this.canvas.getBoundingClientRect(); const mx = this.mouse[0] - r.left, my = this.mouse[1] - r.top; this.hover = (mx >= 0 && my >= 0 && mx < r.width && my < r.height && this.inView(mx, my)) ? this.screenToTile(mx, my) : null; }
    if (this.hover && !this.ui.modalOpen()) { ctx.strokeStyle = this.drag && this.drag.moved ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.strokeRect(this.hover[0] * TILE + ox + 0.5, this.hover[1] * TILE + oy + 0.5, 31, 31); }
    this.present(now);
  }
  drawCreature(ctx, c, now, ox, oy, elev) {
    const [px, py] = this.creaturePos(c, now); const o = c.outfit; if (!o) return;
    if (o.item) { this.things.drawItem(ctx, o.item, px + ox - elev, py + oy - elev, c.x, c.y, 1, now); if (c.id === this.me) this.nameTags.push({ c, x: px + ox + TILE / 2 - elev, y: py + oy - elev, mine: true }); return; }
    let walking = false, frame = 0;
    if (c.walk) { walking = true; const nf = this.things.walkFrames(o.mount || o.type); const p = Math.max(0, Math.min(0.999, (now - (c.walk.start > now && c.walk.prev ? c.walk.prev.start : c.walk.start)) / c.walk.dur)); frame = nf > 1 ? 1 + Math.floor(p * (nf - 1)) % (nf - 1) : 0; }
    let img = this.things.outfitCanvas(o, c.dir, walking, frame); if (!img) img = this.things.outfitCanvas({ ...o, type: 128, mount: 0 }, c.dir, walking, frame % 3); if (!img) return;
    const [dx, dy] = img._disp;
    const bx = px + ox + TILE - img.width - dx - elev, by = py + oy + TILE - img.height - dy - elev;
    ctx.drawImage(img, bx, by);
    this.nameTags.push({ c, x: px + ox + TILE / 2 - dx - elev, y: py + oy - dy - elev - (o.mount ? 12 : 0) });
  }
  present(now) {
    const L = this.layout(); const ctx = this.ctx; const dpr = L.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0b0b'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.off, TILE, TILE, VIEW_W * TILE, VIEW_H * TILE, L.ox, L.oy, VIEW_W * TILE * L.s, VIEW_H * TILE * L.s);
    if (!this.my) return;
    const toScr = (x, y) => [L.ox + (x - TILE) * L.s, L.oy + (y - TILE) * L.s];
    ctx.save(); ctx.beginPath(); ctx.rect(L.ox, L.oy, VIEW_W * TILE * L.s, VIEW_H * TILE * L.s); ctx.clip();
    const F = this.font; const fsc = L.s >= 3.4 ? 2 : 1; const lh = 14 * fsc;
    for (const [lx, ly, n] of this.countLabels) { const [sx, sy] = toScr(lx + 32, ly + 32); const w = F.measure(String(n)) * fsc; F.draw(ctx, String(n), sx - w - 1, sy - 13 * fsc, '#bfbfbf', 'left', fsc); }
    if (this.ui.setting('showNames', true)) for (const n of this.nameTags) {
      const [sx, sy] = toScr(n.x, n.y); const col = n.c.id === this.me ? '#00ff00' : '#00c000';
      F.draw(ctx, n.c.name, sx, sy - 20 * fsc, col, 'center', fsc);
      const bw = 27 * fsc, bh = 4 * fsc, bx = Math.round(sx - bw / 2), by = Math.round(sy - 6 * fsc);
      ctx.fillStyle = '#000'; ctx.fillRect(bx - fsc, by - fsc, bw + 2 * fsc, bh + 2 * fsc); ctx.fillStyle = col; ctx.fillRect(bx, by, bw, bh);
    }
    const [camx, camy] = this.camera(now);
    this.texts = this.texts.filter(t => now - t.start < t.dur);
    // Tibia style: one block per speaker and spot – "Name says:" once, every message as its own line(s) below,
    // the block is centred around the speaker's head (grows up and down)
    const groups = new Map();
    for (const t of this.texts) { const k = t.x + ',' + t.y + '|' + (t.name || '#' + t.color); let g = groups.get(k); if (!g) { g = { x: t.x, y: t.y, name: t.name, color: t.color, lines: [], last: 0 }; groups.set(k, g); } g.lines.push(...t.lines); g.last = Math.max(g.last, t.start); }
    const used = new Map(); // keeps different blocks on the same spot apart
    for (const g of [...groups.values()].sort((a, b) => b.last - a.last)) {
      const lines = (g.name ? [g.name + ' says:'] : []).concat(g.lines.slice(-10));
      const [sx, sy0] = toScr(g.x * TILE - camx + TILE + TILE / 2 - 8, g.y * TILE - camy + TILE - 8); const nameY = sy0 - 22 * fsc;
      const pk = g.x + ',' + g.y; const shift = used.get(pk) || 0;
      let y = nameY - Math.ceil((lines.length - 1) / 2) * lh - shift;
      used.set(pk, shift + Math.ceil(lines.length / 2) * lh + 2 * fsc);
      for (const l of lines) { F.draw(ctx, l, sx, y, g.color, 'center', fsc); y += lh; }
    }
    if (this.status && now < this.status.until) F.draw(ctx, this.status.text, L.ox + VIEW_W * TILE * L.s / 2, L.oy + VIEW_H * TILE * L.s - 22 * fsc, this.status.color, 'center', fsc);
    if (this.ui.setting('showFps', false)) F.draw(ctx, this.fps + ' fps', L.ox + 4, L.oy + 4, '#ffffff', 'left', 1);
    ctx.restore();
    if (this.drag && this.drag.moved && this.drag.item && this.mouse && this.drag.kind !== 'creature') {
      const r = this.canvas.getBoundingClientRect(); const mx = this.mouse[0] - r.left, my = this.mouse[1] - r.top;
      if (mx >= 0 && my >= 0 && mx < r.width && my < r.height) { ctx.globalAlpha = 0.85; const ic = this.things.itemIcon(this.drag.item.id, this.drag.item.n); ctx.drawImage(ic, mx - 16 * L.s, my - 16 * L.s, 32 * L.s, 32 * L.s); ctx.globalAlpha = 1; }
    }
  }
  // ---------- input ----------
  itemName(it) { const n = this.names[it.id] || 'an item'; return (it.n > 1 ? it.n + ' ' : '') + n; }
  look(x, y) {
    const t = this.world.tile(x, y); const c = this.world.creatureAt(x, y);
    if (c && c.outfit && c.outfit.item && c.id !== this.me) { const s = 'You see ' + (this.names[c.outfit.item] || 'an object') + '.'; this.ui.chat(s, '#00ff00'); this.flash(s, '#00ff00'); return; }
    if (c) { const s = 'You see ' + c.name + (c.admin ? ' (Admin)' : '') + '.'; this.ui.chat(s, '#00ff00'); this.flash(s, '#00ff00'); return; }
    if (t && t.length) { const it = t[t.length - 1]; let s = 'You see ' + this.itemName(it) + '.'; if (this.ui.isAdmin()) s += ' [ID ' + (this.extra.c2s[it.id] || it.id) + ']'; if (it.text) s += ' It reads: "' + it.text.replace(/\n/g, ' / ') + '"'; this.ui.chat(s, '#00ff00'); this.flash(s.length > 90 ? s.slice(0, 90) + '…' : s, '#00ff00'); }
  }
  useAt(x, y) {
    const cr = this.world.creatureAt(x, y); const it = this.world.topUsable(x, y);
    const isLever = it && it.tag && it.tag.lever;
    if (cr && cr.id !== this.me && !isLever) { this.send({ r: 'use', cid: cr.id, u: it ? it.u : undefined, x, y }); return; }
    if (!it) return;
    if (it.tag && it.tag.lever && it.tag.lever.action === 'reset') { this.ui.confirm((it.text || 'Reset this game') + '?').then(ok => { if (ok) this.send({ r: 'use', u: it.u, x, y }); }); return; }
    this.send({ r: 'use', u: it.u, x, y });
  }
  startDrag(d, e) { this.drag = { ...d, mx: e.clientX, my: e.clientY, moved: false }; }
  setCursor(c) { document.body.dataset.cursor = c || ''; }
  bindInput() {
    const cv = this.canvas;
    window.addEventListener('keydown', e => {
      if (this.ui.isTyping()) return;
      if (e.code === 'Enter') { this.ui.focusChat(); e.preventDefault(); return; }
      // any normal key = typing into the chat (no need to click it)
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !/^Numpad/.test(e.code) && !(e.code === 'Space' && !this.ui.chatText())) { this.ui.focusChat(); return; }
      if (e.code === 'Escape') { this.path = []; this.drag = null; this.setCursor(''); return; }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.send({ r: 'act' }); this.ui.focusChat(); return; }
      if (KEYDIR[e.code] !== undefined || e.code.startsWith('Control')) { this.keys.add(e.code); this.keyOrder = this.keyOrder.filter(k => k !== e.code); this.keyOrder.push(e.code); if (this.keyOrder.length > 20) this.keyOrder.shift(); e.preventDefault(); if (!e.repeat && KEYDIR[e.code] !== undefined && !e.ctrlKey && this.my && !this.my.auto) { this.path = []; this.tryStep(KEYDIR[e.code]); } }
    });
    window.addEventListener('keyup', e => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.keyOrder = []; });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('mousemove', e => {
      this.mouse = [e.clientX, e.clientY];
      const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
      this.hover = (mx >= 0 && my >= 0 && mx < r.width && my < r.height && this.inView(mx, my)) ? this.screenToTile(mx, my) : null;
      if (this.drag && !this.drag.moved && (Math.abs(e.clientX - this.drag.mx) > 4 || Math.abs(e.clientY - this.drag.my) > 4)) { if (this.drag.item || this.drag.kind === 'creature') { this.drag.moved = true; this.setCursor('target'); } }
    });
    cv.addEventListener('mousedown', e => {
      const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
      if (!this.inView(mx, my) || !this.my) return;
      const [x, y] = this.screenToTile(mx, my);
      if (e.altKey && e.button === 0) { e.preventDefault(); this.path = []; this.send({ r: 'say', text: '/tp ' + x + ' ' + y }); return; } // Alt+click = teleport there
      this.ui.blurChat();
      if ((e.button === 2 && e.shiftKey) || e.button === 1) { this.look(x, y); return; }
      if (e.button === 2 && e.ctrlKey) { const it = this.world.topUsable(x, y); if (it) this.send({ r: 'use', u: it.u, x, y, alt: true }); return; }
      if (e.button === 2) { this.useAt(x, y); return; }
      if (e.button !== 0) return;
      const it = this.world.topMovable(x, y);
      if (e.shiftKey && !it) { this.look(x, y); return; } const cr = this.world.creatureAt(x, y);
      if (cr && cr.id !== this.me && !e.ctrlKey && !e.shiftKey) this.startDrag({ kind: 'creature', creature: cr.id, x, y }, e);
      else this.startDrag({ kind: 'map', item: it, x, y, ctrlClick: e.ctrlKey, lookClick: e.shiftKey }, e);
    });
    document.addEventListener('mouseup', e => {
      if (e.button !== 0 || !this.drag) return; const d = this.drag; this.drag = null; this.setCursor('');
      if (!d.moved) { if (d.lookClick) this.look(d.x, d.y); else if (d.ctrlClick) this.useAt(d.x, d.y); else if (d.kind === 'map' || d.kind === 'creature') this.walkTo(d.x, d.y); else if (d.onClick) d.onClick(e); return; }
      const target = this.ui.dropTarget(e) || this.mapTarget(e);
      if (!target) return;
      if (d.kind === 'creature') { if (target.k === 'map') this.send({ r: 'push', id: d.creature, x: target.x, y: target.y }); return; }
      if (!d.item) return;
      const from = d.kind === 'map' ? { k: 'map', x: d.x, y: d.y, u: d.item.u } : d.from;
      if (target.k === 'map' && from.k === 'map' && target.x === from.x && target.y === from.y) return;
      if (target.k === 'slot' && from.k === 'slot' && target.s === from.s) return;
      if (target.k === 'cont' && from.k === 'cont' && target.i === from.i) return;
      const n = d.item.n || 1; const stack = this.things.attr(d.item.id).stackable;
      const go = count => this.send({ r: 'move', from, to: target, count });
      if (from.k === 'new') { go(stack ? (e.shiftKey ? 1 : 100) : 1); return; }
      if (n <= 1 || !stack || (d.item.tag && d.item.tag.zone === '4gewinnt')) go(1);
      else if (e.ctrlKey) go(n);
      else if (e.shiftKey) go(1);
      else this.ui.askCount(n, this.itemName({ id: d.item.id })).then(c => { if (c) go(c); });
    });
  }
  mapTarget(e) {
    const r = this.canvas.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
    if (mx < 0 || my < 0 || mx >= r.width || my >= r.height || !this.inView(mx, my)) return null;
    const [x, y] = this.screenToTile(mx, my); return { k: 'map', x, y };
  }
}
