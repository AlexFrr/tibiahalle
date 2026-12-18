// Client: Darstellung, Eingabe, Vorhersage der eigenen Bewegung
import { TILE } from './tibia.js';
import { DXY, dirFromDelta, lookDir, findPath } from './world.js';
import { STEP_MS, DIAG_MS } from './host.js';

const VIEW_W = 15, VIEW_H = 11;
const KEYDIR = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3, KeyE: 4, KeyC: 5, KeyZ: 6, KeyY: 6, KeyQ: 7,
  Numpad8: 0, Numpad6: 1, Numpad2: 2, Numpad4: 3, Numpad9: 4, Numpad3: 5, Numpad1: 6, Numpad7: 7 };

export class Client {
  constructor({ canvas, things, names, world, send, ui }) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.things = things; this.names = names; this.world = world; this.send = send; this.ui = ui;
    this.off = document.createElement('canvas'); this.off.width = (VIEW_W + 2) * TILE; this.off.height = (VIEW_H + 2) * TILE; this.octx = this.off.getContext('2d');
    this.me = null; this.seq = 0; this.pending = new Set(); this.keys = new Set(); this.path = []; this.effects = []; this.texts = []; this.status = null;
    this.drag = null; this.hover = null; this.mouse = null; this.chatFocus = false; this.lastStepReq = 0; this.dirty = true;
    this.bindInput();
    const loop = () => { requestAnimationFrame(loop); try { this.tick(); this.render(); } catch (e) { console.error(e); if (!this._errShown) { this._errShown = true; this.ui.chat('Render error: ' + e.message, '#ff4040'); } } }; requestAnimationFrame(loop);
  }
  get my() { return this.world.creatures.get(this.me); }
  // ---------- Nachrichten vom Host ----------
  onOp(op) {
    switch (op.t) {
      case 'snap': this.world.loadSnapshot(op.s); this.me = op.you; this.pending.clear(); this.ui.onSnapshot && this.ui.onSnapshot(); break;
      case 'step':
        if (op.id === this.me && op.seq !== undefined && this.pending.has(op.seq)) { this.pending.delete(op.seq); break; }
        this.world.apply(op); break;
      case 'pos':
        if (op.id === this.me) { if (op.seq !== undefined) this.pending.clear(); this.path = []; }
        this.world.apply(op); break;
      case 'fx': this.effects.push({ x: op.x, y: op.y, e: op.e, start: performance.now() }); break;
      case 'say': this.addText(op); if (op.name) this.ui.chat(op.name + ': ' + op.text, '#ffff00'); else this.ui.chat(op.text, op.color); break;
      case 'msg': this.status = { text: op.text, color: op.color, until: performance.now() + 4000 }; this.ui.chat(op.text, op.color); break;
      case 'kick': this.ui.chat(op.text, '#ff4040'); alert(op.text); break;
      default: this.world.apply(op);
    }
    if (['join', 'leave', 'outfit', 'admin', 'setting'].includes(op.t)) this.ui.onPlayers && this.ui.onPlayers();
  }
  addText(op) {
    const lines = [];
    if (op.name) lines.push(op.name + ' says:');
    const words = op.text.split(' '); let cur = '';
    for (const w of words) { if ((cur + ' ' + w).trim().length > 32) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }
    if (cur.trim()) lines.push(cur.trim());
    this.texts.push({ x: op.x, y: op.y, lines, color: op.color || '#ffff00', start: performance.now(), dur: 2500 + op.text.length * 60, head: !!op.name });
  }
  // ---------- Eigene Bewegung ----------
  canStepNow() { const c = this.my; if (!c) return false; const w = c.walk; if (!w) return true; return performance.now() >= w.start + w.dur - 25; }
  tryStep(d) {
    const c = this.my; if (!c || !this.canStepNow()) return false;
    const nx = c.x + DXY[d][0], ny = c.y + DXY[d][1];
    const s = ++this.seq;
    if (this.world.walkable(nx, ny, this.me)) {
      const dur = d < 4 ? STEP_MS : DIAG_MS;
      this.world.apply({ t: 'step', id: this.me, x: nx, y: ny, dir: lookDir(d), dur }); this.pending.add(s);
    } else { c.dir = lookDir(d); this.path = []; }
    this.send({ r: 'step', dir: d, seq: s }); return true;
  }
  tick() {
    if (!this.my) return;
    if (!this.chatFocus) {
      let d = -1; for (const k of this.keys) if (KEYDIR[k] !== undefined) d = KEYDIR[k];
      if (d >= 0) { this.path = []; if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) { if (d < 4 && this.my.dir !== d) { this.my.dir = d; this.send({ r: 'turn', dir: d }); } } else this.tryStep(d); return; }
    }
    if (this.path.length && this.canStepNow()) { const d = this.path.shift(); const c = this.my; const nx = c.x + DXY[d][0], ny = c.y + DXY[d][1]; if (!this.world.walkable(nx, ny, this.me)) { this.path = []; return; } this.tryStep(d); }
  }
  walkTo(x, y) { const c = this.my; if (!c) return; const p = findPath(this.world, c.x, c.y, x, y, this.me); this.path = p || []; if (!p) this.flash('Dorthin gibt es keinen Weg.'); }
  flash(text) { this.status = { text, color: '#ffffff', until: performance.now() + 2500 }; }
  // ---------- Kamera ----------
  creaturePos(c, now) {
    let x = c.x * TILE, y = c.y * TILE;
    if (c.walk) { const p = (now - c.walk.start) / c.walk.dur; if (p >= 1) c.walk = null; else { x = (c.walk.fx + (c.x - c.walk.fx) * p) * TILE; y = (c.walk.fy + (c.y - c.walk.fy) * p) * TILE; } }
    return [Math.round(x), Math.round(y)];
  }
  camera(now) { const c = this.my; if (!c) return [0, 0]; const [x, y] = this.creaturePos(c, now); return [x - Math.floor(VIEW_W / 2) * TILE, y - Math.floor(VIEW_H / 2) * TILE]; }
  layout() {
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight, dpr = window.devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(cw * dpr) || this.canvas.height !== Math.round(ch * dpr)) { this.canvas.width = Math.round(cw * dpr); this.canvas.height = Math.round(ch * dpr); }
    const s = Math.min(cw / (VIEW_W * TILE), ch / (VIEW_H * TILE)); const vw = VIEW_W * TILE * s, vh = VIEW_H * TILE * s;
    return { s, ox: (cw - vw) / 2, oy: (ch - vh) / 2, dpr };
  }
  screenToTile(mx, my) { const L = this.layout(); const now = performance.now(); const [cx, cy] = this.camera(now); const wx = (mx - L.ox) / L.s + cx, wy = (my - L.oy) / L.s + cy; return [Math.floor(wx / TILE), Math.floor(wy / TILE)]; }
  // ---------- Zeichnen ----------
  render() {
    const now = performance.now(); const ctx = this.octx; const th = this.things;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, this.off.width, this.off.height);
    if (!this.my) return this.present(now);
    const [camx, camy] = this.camera(now);
    // Offscreen hat 1 Feld Rand oben/links
    const ox = Math.round(-camx) + TILE, oy = Math.round(-camy) + TILE;
    const tx0 = Math.floor(camx / TILE) - 1, ty0 = Math.floor(camy / TILE) - 1;
    // Kreaturen nach Zeichenfeld sortieren
    const byTile = new Map();
    for (const c of this.world.creatures.values()) {
      let k = c.x + ',' + c.y;
      if (c.walk && (now - c.walk.start) < c.walk.dur) { const dx = c.x - c.walk.fx, dy = c.y - c.walk.fy; if (dx < 0 || dy < 0) k = c.walk.fx + ',' + c.walk.fy; }
      (byTile.get(k) || byTile.set(k, []).get(k)).push(c);
    }
    this.nameTags = []; this.countLabels = [];
    for (let y = ty0; y <= ty0 + VIEW_H + 3; y++) for (let x = tx0; x <= tx0 + VIEW_W + 3; x++) {
      const t = this.world.tile(x, y); const sx = x * TILE + ox, sy = y * TILE + oy;
      let elev = 0;
      if (t) {
        const order = [[], [], [], []]; // ground/border, bottom, normal, top
        for (const it of t) { const a = th.attr(it.id); const k = a.ground || a.groundBorder ? 0 : a.onBottom ? 1 : a.onTop ? 3 : 2; order[k].push(it); }
        for (let k = 0; k < 3; k++) for (const it of order[k]) {
          if (this.drag && this.drag.moved && this.drag.item && this.drag.item.u === it.u) continue;
          th.drawItem(ctx, it.id, sx - elev, sy - elev, x, y, it.n, now);
          if (it.n > 1 && (th.attr(it.id).stackable)) this.countLabels.push([sx - elev + 31, sy - elev + 31, it.n]);
          elev = Math.min(24, elev + (th.attr(it.id).elevation || 0));
        }
        const cs = byTile.get(x + ',' + y); if (cs) for (const c of cs) this.drawCreature(ctx, c, now, ox, oy, elev);
        for (const it of order[3]) th.drawItem(ctx, it.id, sx, sy, x, y, it.n, now);
      } else { const cs = byTile.get(x + ',' + y); if (cs) for (const c of cs) this.drawCreature(ctx, c, now, ox, oy, 0); }
    }
    ctx.font = 'bold 9px Verdana'; ctx.textAlign = 'right'; ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.fillStyle = '#e0e0e0';
    for (const [lx, ly, n] of this.countLabels) { ctx.strokeText(n, lx, ly); ctx.fillText(n, lx, ly); }
    // Effekte
    this.effects = this.effects.filter(e => { const f = Math.floor((now - e.start) / 100); return th.drawEffect(ctx, e.e, e.x * TILE + ox, e.y * TILE + oy, f); });
    // Hover-Rahmen
    if (this.hover) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(this.hover[0] * TILE + ox + 0.5, this.hover[1] * TILE + oy + 0.5, 31, 31); }
    this.present(now, ox, oy);
  }
  drawCreature(ctx, c, now, ox, oy, elev) {
    const [px, py] = this.creaturePos(c, now); const o = c.outfit; if (!o) return;
    let walking = false, frame = 0;
    if (c.walk) { walking = true; const nf = this.things.walkFrames(o.type); const p = (now - c.walk.start) / c.walk.dur; frame = nf > 1 ? 1 + Math.floor(p * (nf - 1) * 1.0) % (nf - 1) : 0; }
    const img = this.things.outfitCanvas(o, c.dir, walking, frame); if (!img) return;
    const [dx, dy] = img._disp;
    const bx = px + ox + TILE - img.width - dx - elev, by = py + oy + TILE - img.height - dy - elev;
    ctx.drawImage(img, bx, by);
    this.nameTags.push({ c, x: px + ox + TILE / 2 - dx, y: py + oy - dy - elev - 4 });
  }
  present(now, ox = 0, oy = 0) {
    const L = this.layout(); const ctx = this.ctx; const dpr = L.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#111'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.off, TILE, TILE, VIEW_W * TILE, VIEW_H * TILE, L.ox, L.oy, VIEW_W * TILE * L.s, VIEW_H * TILE * L.s);
    if (!this.my) return;
    const toScr = (x, y) => [L.ox + (x - TILE) * L.s, L.oy + (y - TILE) * L.s];
    ctx.save(); ctx.beginPath(); ctx.rect(L.ox, L.oy, VIEW_W * TILE * L.s, VIEW_H * TILE * L.s); ctx.clip();
    const fs = Math.max(11, Math.round(11 * L.s / 1.5));
    ctx.font = `bold ${fs}px Verdana, Tahoma, sans-serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const outline = (text, x, y, color) => { ctx.lineWidth = Math.max(2.5, fs / 4); ctx.strokeStyle = '#000'; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y); };
    // Namen + Lebensbalken
    for (const n of this.nameTags) {
      const [sx, sy] = toScr(n.x, n.y); const col = n.c.id === this.me ? '#00ff00' : '#00c000';
      outline(n.c.name + (n.c.admin ? ' ★' : ''), sx, sy - 6 * L.s / 1.5, col);
      const bw = 27 * L.s / 1.5, bh = 4 * L.s / 1.5; ctx.fillStyle = '#000'; ctx.fillRect(sx - bw / 2 - 1, sy - 2, bw + 2, bh + 2); ctx.fillStyle = col; ctx.fillRect(sx - bw / 2, sy - 1, bw, bh);
    }
    // Sprechtexte
    const camx = this.camera(now)[0], camy = this.camera(now)[1];
    this.texts = this.texts.filter(t => now - t.start < t.dur);
    const stackY = new Map();
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]; const key = t.x + ',' + t.y; const off = stackY.get(key) || 0;
      const [sx, sy] = toScr(t.x * TILE - camx + TILE + TILE / 2 - 8, t.y * TILE - camy + TILE - 28);
      const lh = fs + 2; let y = sy - off - (t.lines.length - 1) * lh;
      for (const l of t.lines) { outline(l, sx, y, t.color); y += lh; }
      stackY.set(key, off + t.lines.length * lh + 4);
    }
    // Statusmeldung unten
    if (this.status && now < this.status.until) { const [cx] = toScr(TILE + VIEW_W * TILE / 2, 0); outline(this.status.text, cx, L.oy + VIEW_H * TILE * L.s - 14, this.status.color); }
    // gezogenes Item am Mauszeiger
    if (this.drag && this.drag.moved && this.drag.item && this.mouse) {
      ctx.globalAlpha = 0.85; ctx.imageSmoothingEnabled = false;
      const tmp = document.createElement('canvas'); tmp.width = tmp.height = 64; const tc = tmp.getContext('2d');
      this.things.drawItem(tc, this.drag.item.id, 32, 32, this.drag.x, this.drag.y, this.drag.item.n, now);
      ctx.drawImage(tmp, this.mouse[0] - 48 * L.s, this.mouse[1] - 48 * L.s, 64 * L.s, 64 * L.s); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  // ---------- Eingabe ----------
  itemName(it) { const n = this.names[it.id] || 'etwas'; return (it.n > 1 ? it.n + ' ' : '') + n; }
  bindInput() {
    const cv = this.canvas;
    window.addEventListener('keydown', e => {
      if (this.ui.isTyping()) return;
      if (e.code === 'Enter') { this.ui.focusChat(); e.preventDefault(); return; }
      if (KEYDIR[e.code] !== undefined || e.code.startsWith('Control')) { this.keys.add(e.code); e.preventDefault(); }
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('mousemove', e => {
      const r = cv.getBoundingClientRect(); this.mouse = [e.clientX - r.left, e.clientY - r.top]; this.hover = this.screenToTile(...this.mouse);
      if (this.drag && !this.drag.moved && (Math.abs(this.mouse[0] - this.drag.mx) > 5 || Math.abs(this.mouse[1] - this.drag.my) > 5)) this.drag.moved = true;
    });
    cv.addEventListener('mouseleave', () => { this.hover = null; });
    cv.addEventListener('mousedown', e => {
      const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; const [x, y] = this.screenToTile(mx, my);
      this.ui.blurChat();
      if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { // benutzen
        const it = this.world.topUsable(x, y); if (!it) return;
        if (it.tag && it.tag.lever && it.tag.lever.action === 'reset') { this.ui.confirm((it.text || 'Reset this game') + '?').then(ok => { if (ok) this.send({ r: 'use', u: it.u, x, y }); }); return; }
        this.send({ r: 'use', u: it.u, x, y }); return;
      }
      if (e.button !== 0) return;
      if (e.shiftKey) { // ansehen
        const t = this.world.tile(x, y); const c = this.world.creatureAt(x, y);
        if (c) this.ui.chat('Du siehst ' + c.name + '.', '#00ff00');
        else if (t && t.length) { const it = t[t.length - 1]; let s = 'Du siehst ' + this.itemName(it) + '.'; if (it.text) s += ' Da steht: "' + it.text.replace(/\n/g, ' / ') + '"'; this.ui.chat(s, '#00ff00'); }
        return;
      }
      const it = this.world.topMovable(x, y);
      this.drag = { item: it, x, y, mx, my, moved: false };
    });
    window.addEventListener('mouseup', e => {
      if (e.button !== 0 || !this.drag) return; const d = this.drag; this.drag = null;
      const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; const [x, y] = this.screenToTile(mx, my);
      if (d.moved && d.item) {
        if (x === d.x && y === d.y) return;
        const n = d.item.n || 1; const send = count => this.send({ r: 'mv', u: d.item.u, fx: d.x, fy: d.y, x, y, count });
        if (n <= 1 || !this.things.attr(d.item.id).stackable || (d.item.tag && d.item.tag.zone === '4gewinnt')) send(1);
        else if (e.ctrlKey) send(n);
        else if (e.shiftKey) send(1);
        else this.ui.askCount(n, this.itemName({ id: d.item.id })).then(c => { if (c) send(c); });
        return;
      }
      if (!d.moved) this.walkTo(d.x, d.y);
    });
  }
}
