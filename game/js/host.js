// Host = referee. Validates every action and distributes changes to everyone.
import { DXY, lookDir } from './world.js';

export const STEP_MS = 45; // overworld walking speed (ms per field)
export const GAME_STEP_MS = 100; // speed inside games that control it (race etc.) – not affected by the overworld speed // GM speed for everybody (was 260)
const COLORS = { white: '#ffffff', green: '#00ee00', orange: '#f6a731', red: '#ff4040', blue: '#9f9dfd', yellow: '#ffff00' };
export const SLOTS = ['head', 'neck', 'back', 'body', 'right', 'left', 'legs', 'feet', 'ring', 'ammo'];
const RANGE = 9;

export class Host {
  constructor(world, games, spawn, layout, extra) {
    this.world = world; this.games = games; this.spawn = spawn; this.layout = layout || {}; this.extra = extra || { slots: {}, containers: {}, s2c: {} };
    this.conns = new Map(); this.local = null; this.nextPid = 1; this.timers = new Set();
    this.invs = new Map(); // pid -> inventory
    this.savedInvs = {}; // name -> inventory (persistence)
    this.savedPos = {}; // name -> [x, y]
    this.hb = setInterval(() => { const now = Date.now(); for (const [pid, c] of [...this.conns]) if (c._seen && now - c._seen > 15000) { try { c.close(); } catch (e) { } if (!c._closed) { c._closed = true; c.onclose(); } } }, 4000);
    world.settings.stepMs = STEP_MS; world.settings.speedV2 = true; world.settings.diagonalFactor = 1.5;
    for (const g of games) g.setup && g.setup(this);
    this.baseline = new Map(); for (const [k, t] of world.tiles) this.baseline.set(k, t.map(i => JSON.parse(JSON.stringify(i))));
  }
  // ---- distribution ----
  emit(op, onlyPid) {
    if (onlyPid === undefined) this.world.apply(op);
    const msg = { op };
    for (const [pid, c] of this.conns) if (onlyPid === undefined || pid === onlyPid) { try { c.send(msg); } catch (e) { console.error(e); } }
    if (this.local && (onlyPid === undefined || onlyPid === this.local.pid)) this.local.sink(op);
  }
  emitBatch(ops) { if (!ops.length) return; for (const op of ops) this.world.apply(op); for (const c of this.conns.values()) { try { c.send({ ops }); } catch (e) { console.error(e); } } if (this.local) for (const op of ops) this.local.sink(op); }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); try { fn(); } catch (e) { console.error(e); } }, ms); this.timers.add(t); return t; }
  // ---- players ----
  freeSpot(x, y) { for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (this.world.walkable(x + dx, y + dy)) return [x + dx, y + dy]; return [x, y]; }
  addPlayer(name, outfit, admin) {
    const pid = this.nextPid++;
    let n = String(name || 'Player').replace(/[^\w äöüÄÖÜß'.-]/g, '').slice(0, 20).trim() || 'Player';
    const sp = this.savedPos[n] || this.spawn; const [x, y] = this.freeSpot(sp[0], sp[1]);
    const used = new Set([...this.world.creatures.values()].map(c => c.name)); const base = n; let i = 2; while (used.has(n)) n = base + ' ' + (i++);
    const inv = this.savedInvs[n] || this.newInv(); this.invs.set(pid, inv);
    return { id: pid, name: n, x, y, dir: 2, outfit: this.cleanOutfit(outfit), admin: !!admin };
  }
  newInv() { const inv = { slots: {} }; for (const s of SLOTS) inv.slots[s] = null; inv.slots.back = { u: this.newUid(), id: this.games._ids.bp_red || 2867, items: [] }; return inv; }
  cleanOutfit(o) { o = o || {}; const n = v => Math.max(0, Math.min(132, parseInt(v) || 0)); return { type: parseInt(o.type) || 128, head: n(o.head), body: n(o.body), legs: n(o.legs), feet: n(o.feet), addons: (parseInt(o.addons) || 0) & 3, mount: parseInt(o.mount) || 0 }; }
  join(c, sinkPid) {
    this.emit({ t: 'join', c: this.pub(c) });
    this.sendSnap(c.id); this.sendInv(c.id);
    this.emit({ t: 'fx', x: c.x, y: c.y, e: 11 });
    for (const g of this.games) g.onJoin && g.onJoin(this, c);
  }
  sendSnap(pid) { this.world.settings.spots = this.games.filter(g => g.spawn).map(g => [g.id, g.spawn[0], g.spawn[1]]); this.emit({ t: 'snap', s: this.world.snapshot(), you: pid }, pid); }
  localJoin(name, outfit, sink) {
    const c = this.addPlayer(name, outfit, true); this.local = { pid: c.id, sink, name: c.name };
    this.join(c); return c.id;
  }
  pub(c) { return { id: c.id, name: c.name, x: c.x, y: c.y, dir: c.dir, outfit: c.outfit, admin: c.admin }; }
  attach(conn) {
    let pid = null; let lastMsgs = [];
    conn.onmessage = m => {
      conn._seen = Date.now();
      if (m && m.r === 'ping') return;
      if (m && m.r === 'resnap' && pid !== null) { this.sendSnap(pid); return; }
      if (m && m.r === 'bye') { if (!conn._closed) { conn._closed = true; conn.onclose(); } return; }
      if (pid === null) {
        if (!m || m.r !== 'hello') return;
        if (m.v !== window.GAME_VERSION) {
          if (m.v > window.GAME_VERSION) { // a friend already has a newer version -> the host updates itself right now, everybody reconnects
            conn.send({ op: { t: 'hostupdate', v: m.v } }); conn.send({ op: { t: 'kick', text: 'The host is updating to v' + m.v + ' – reconnecting automatically…', reconnect: true } });
            if (!this._selfUpdating && window._forceUpdate) { this._selfUpdating = true; this.msgAll('A player has v' + m.v + ' – the host installs the update now and everybody reconnects.', 'orange'); setTimeout(() => window._forceUpdate(true), 1500); }
            return;
          }
          conn.send({ op: { t: 'kick', text: 'Version mismatch: host has v' + window.GAME_VERSION + ', you have v' + m.v + '. Both please restart the game (auto-update).' } }); return; }
        const c = this.addPlayer(m.name, m.outfit, false); pid = c.id; this.conns.set(pid, conn);
        this.join(c); this.msgAll(c.name + ' has joined.', 'green');
        return;
      }
      // simple flood protection
      const now = Date.now(); lastMsgs.push(now); if (lastMsgs.length > 60) lastMsgs = lastMsgs.filter(t => now - t < 1000); if (lastMsgs.length > 120) return;
      try { this.handle(pid, m); } catch (e) { console.error('host handle', e); }
    };
    conn.onclose = () => {
      if (pid === null) return; const c = this.world.creatures.get(pid); this.conns.delete(pid);
      if (c) { this.savedInvs[c.name] = this.invs.get(pid); this.savedPos[c.name] = [c.x, c.y]; }
      this.invs.delete(pid); this.emit({ t: 'leave', id: pid }); if (c) this.msgAll(c.name + ' has left.', 'green');
      for (const g of this.games) { try { g.onLeave && g.onLeave(this, pid); } catch (e) { console.error(e); } }
    };
  }
  handleLocal(m) { if (this.local) { try { this.handle(this.local.pid, m); } catch (e) { console.error('host handle', e); } } }
  // ---- messages ----
  msg(pid, text, color = 'white') { this.emit({ t: 'msg', text, color: COLORS[color] || color }, pid); }
  msgAll(text, color = 'white') { this.emit({ t: 'msg', text, color: COLORS[color] || color }); }
  sayAt(x, y, text, color = 'orange', name = null) { this.emit({ t: 'say', x, y, text, name, color: COLORS[color] || color }); }
  effect(x, y, e) { this.emit({ t: 'fx', x, y, e }); }
  gameState(pid, data) { this.emit({ t: 'game', ...data }, pid); }
  // ---- item API for games ----
  newUid() { return this.world.nextUid++; }
  addItem(x, y, id, extra = {}) { const item = { u: this.newUid(), id, ...extra }; this.emit({ t: 'add', x, y, item }); return item; }
  moveItem(uid, x, y) { const f = this.world.findItem(uid); if (!f) return false; this.emit({ t: 'mv', u: uid, fx: f.x, fy: f.y, x, y }); return true; }
  removeItem(uid) { const f = this.world.findItem(uid); if (f) this.emit({ t: 'rm', x: f.x, y: f.y, u: uid }); }
  // doors on the map open when somebody walks in and close again when nobody stands there
  autoDoor(x, y) {
    const t = this.world.tile(x, y); if (!t) return; const doors = this.extra.doors || {};
    for (const it of t) if (it.ad && this.world.attr(it.id).notWalkable && doors[it.id]) { this.transform(it.u, doors[it.id]); this._openDoors = this._openDoors || new Map(); this._openDoors.set(it.u, { x, y, t: performance.now() }); }
    if (this._openDoors && !this._doorTimer) this._doorTimer = setInterval(() => {
      const now = performance.now();
      for (const [u, e] of [...this._openDoors]) { if (now - e.t < 1500 || this.world.creatureAt(e.x, e.y)) { if (this.world.creatureAt(e.x, e.y)) e.t = now; continue; }
        const f = this.world.findItem(u); this._openDoors.delete(u); if (!f || !doors[f.item.id]) continue; if (this.world.tile(e.x, e.y).some(i => i !== f.item && this.world.canMove(i))) continue; this.transform(u, doors[f.item.id]); }
    }, 500);
  }
  transform(uid, id, tag) { const f = this.world.findItem(uid); if (f) this.emit({ t: 'tf', x: f.x, y: f.y, u: uid, id, tag }); }
  giveItem(pid, id, n = 1) {
    const inv = this.invs.get(pid); const c = this.world.creatures.get(pid); if (!c) return false; const bp = inv && inv.slots.back; const st = this.world.attr(id).stackable;
    if (bp && bp.items) {
      const same = st && bp.items.find(i => i.id === id && (i.n || 1) + n <= 100);
      if (same) { same.n = (same.n || 1) + n; this.sendInv(pid); return true; }
      if (bp.items.length < this.contCap(bp)) { const it = { u: this.newUid(), id }; if (n > 1) it.n = n; bp.items.unshift(it); this.sendInv(pid); return true; }
    }
    this.addItem(c.x, c.y, id, n > 1 ? { n } : {}); this.msg(pid, 'Your backpack is full – it was put at your feet.'); return true;
  }
  setFlag(pid, k, v) { this.emit({ t: 'cflag', id: pid, k, v }); }
  stepCreature(pid, x, y, dir, dur) { const c = this.world.creatures.get(pid); if (!c) return; this.emit({ t: 'step', id: pid, x, y, dir, dur }); for (const g of this.games) g.onStep && g.onStep(this, c, x, y); }
  setOutfit(pid, outfit) { this.emit({ t: 'outfit', id: pid, outfit }); }
  teleport(pid, x, y) { const c = this.world.creatures.get(pid); if (!c) return; [x, y] = this.freeSpot(x, y); this.effect(c.x, c.y, 3); this.emit({ t: 'pos', id: pid, x, y }); this.effect(x, y, 11); }
  resetZone(zone, rect) {
    const ops = [];
    for (const { x, y, item } of this.world.itemsWhere(i => i.tag && i.tag.zone === zone)) ops.push({ t: 'rm', x, y, u: item.u });
    this.emitBatch(ops); const ops2 = []; const done = new Set();
    for (let y = rect[1]; y <= rect[3]; y++) for (let x = rect[0]; x <= rect[2]; x++) {
      const b = this.baseline.get(x + ',' + y); if (!b) continue;
      ops2.push({ t: 'tile', x, y, items: b.map(i => JSON.parse(JSON.stringify(i))) }); done.add(x + ',' + y);
    }
    for (const [k, b] of this.baseline) { if (done.has(k)) continue; if (b.some(i => i.tag && i.tag.zone === zone)) { const [x, y] = k.split(',').map(Number); ops2.push({ t: 'tile', x, y, items: b.map(i => JSON.parse(JSON.stringify(i))) }); } }
    this.emitBatch(ops2);
  }
  // ---- inventory ----
  sendInv(pid) { const inv = this.invs.get(pid); if (inv) this.emit({ t: 'inv', inv }, pid); }
  contCap(item) { return Math.min(40, this.extra.containers[item.id] || 20); }
  slotAccepts(slot, id) {
    const st = this.extra.slots[id];
    if (slot === 'back') return !!this.world.attr(id).container;
    if (slot === 'right' || slot === 'left') return !st || st === 'hand' || st === 'two' || st === 'ammo';
    return st === slot;
  }
  // take `count` from a source; returns {item, commit()} or error string
  takeFrom(pid, c, from, count) {
    const inv = this.invs.get(pid);
    if (from.k === 'map') {
      const t = this.world.tile(from.x, from.y); if (!t) return 'Nothing there.'; const it = t.find(e => e.u === from.u); if (!it) return 'It is gone.';
      if (!this.world.canMove(it)) return 'You cannot move this object.';
      if (!c.admin && this.world.settings.tibiaRange && Math.max(Math.abs(c.x - from.x), Math.abs(c.y - from.y)) > 1 && !it.tag) return 'You have to be next to it.';
      if (Math.max(Math.abs(c.x - from.x), Math.abs(c.y - from.y)) > RANGE) return 'This is too far away.';
      const n = it.n || 1; const k = Math.max(1, Math.min(n, count || 1));
      return { item: it, k, n, src: 'map', commit: (dest) => {
        if (k < n) { this.emit({ t: 'cnt', x: from.x, y: from.y, u: it.u, n: n - k }); const ni = { u: this.newUid(), id: it.id }; if (k > 1) ni.n = k; if (it.tag) ni.tag = { zone: it.tag.zone }; return ni; }
        if (dest && dest.k === 'map') return it; // will be moved with 'mv'
        this.emit({ t: 'rm', x: from.x, y: from.y, u: it.u }); return it;
      } };
    }
    if (from.k === 'slot' || from.k === 'cont') {
      if (!inv) return 'No inventory.';
      let it, take;
      if (from.k === 'slot') { it = inv.slots[from.s]; take = () => { inv.slots[from.s] = null; }; }
      else { const bp = inv.slots.back; if (!bp || !bp.items) return 'No backpack.'; it = bp.items[from.i]; take = () => bp.items.splice(from.i, 1); }
      if (!it) return 'Nothing there.';
      const n = it.n || 1; const k = Math.max(1, Math.min(n, count || 1));
      return { item: it, k, n, src: 'inv', commit: () => { if (k < n) { it.n = n - k; const ni = { u: this.newUid(), id: it.id }; if (k > 1) ni.n = k; return ni; } take(); return it; } };
    }
    if (from.k === 'new') {
      if (!c.admin) return 'Only admins can create items.';
      const id = parseInt(from.id); if (!this.world.things.item(id)) return 'Unknown item.';
      const stack = this.world.attr(id).stackable; const k = stack ? Math.max(1, Math.min(100, count || 1)) : 1;
      return { item: { id }, k, n: k, src: 'new', commit: () => { const ni = { u: this.newUid(), id }; if (k > 1) ni.n = k; if (this.world.attr(id).container) ni.items = []; return ni; } };
    }
    return 'Invalid source.';
  }
  handleMove(pid, c, m) {
    const from = m.from || {}, to = m.to || {};
    const src = this.takeFrom(pid, c, from, parseInt(m.count) || 1);
    if (typeof src === 'string') { this.msg(pid, src); return; }
    const inv = this.invs.get(pid); const id = src.item.id; const a = this.world.attr(id);
    if (to.k === 'trash') { if (!c.admin) return; src.commit(to); if (src.src === 'inv') this.sendInv(pid); this.effect(c.x, c.y, 3); return; }
    if (to.k === 'map') {
      if (Math.max(Math.abs(c.x - to.x), Math.abs(c.y - to.y)) > RANGE) { this.msg(pid, 'This is too far away.'); return; }
      if (!this.world.canDropOn(to.x, to.y)) { this.msg(pid, 'There is not enough room.'); return; }
      const mm = { fx: from.k === 'map' ? from.x : undefined, fy: from.k === 'map' ? from.y : undefined, x: to.x, y: to.y, count: src.k, u: src.item.u };
      for (const g of this.games) if (g.onMove && g.onMove(this, c, src.item, mm) === false) return;
      if (mm.count !== src.k) { src.k = Math.max(1, Math.min(src.n, mm.count)); }
      const tgt = this.world.tile(mm.x, mm.y); const top = tgt && tgt[tgt.length - 1];
      const tagged = it => it && it.tag && it.tag.color;
      const canMerge = a.stackable && top && top.id === id && (top.n || 1) + src.k <= 100 && !tagged(src.item) && !tagged(top) && top.u !== src.item.u;
      if (from.k === 'map' && src.k >= src.n && !canMerge) { this.emit({ t: 'mv', u: src.item.u, fx: from.x, fy: from.y, x: mm.x, y: mm.y }); }
      else {
        const it = src.commit(to);
        if (from.k === 'map' && it === src.item && src.k >= src.n) this.emit({ t: 'rm', x: from.x, y: from.y, u: it.u });
        if (canMerge) this.emit({ t: 'cnt', x: mm.x, y: mm.y, u: top.u, n: (top.n || 1) + src.k });
        else this.emit({ t: 'add', x: mm.x, y: mm.y, item: it });
      }
      if (src.src === 'inv') this.sendInv(pid);
      for (const g of this.games) g.afterMove && g.afterMove(this, c, src.item, mm);
      return;
    }
    if (!inv) return;
    if (to.k === 'slot') {
      if (!SLOTS.includes(to.s)) return;
      if (!this.slotAccepts(to.s, id)) { this.msg(pid, 'You cannot dress this object there.'); return; }
      const cur = inv.slots[to.s];
      if (cur && cur.id === id && a.stackable && (cur.n || 1) + src.k <= 100) { src.commit(to); cur.n = (cur.n || 1) + src.k; }
      else if (cur) {
        // swap into backpack if possible
        const bp = inv.slots.back; if (to.s === 'back' || !bp || !bp.items || bp.items.length >= this.contCap(bp)) { this.msg(pid, 'There is no room – take off the current item first.'); return; }
        const it = src.commit(to); bp.items.unshift(cur); inv.slots[to.s] = it;
      } else { const it = src.commit(to); inv.slots[to.s] = it; if (it.items === undefined && this.world.attr(it.id).container && to.s === 'back') it.items = []; }
      this.sendInv(pid); return;
    }
    if (to.k === 'cont') {
      const bp = inv.slots.back; if (!bp || !bp.items) { this.msg(pid, 'You have no container.'); return; }
      if (from.k === 'slot' && from.s === 'back') { this.msg(pid, 'This is impossible.'); return; }
      const ti = to.i !== undefined ? bp.items[to.i] : null;
      if (ti && ti.id === id && a.stackable && (ti.n || 1) + src.k <= 100) { src.commit(to); ti.n = (ti.n || 1) + src.k; }
      else { if (bp.items.length >= this.contCap(bp)) { this.msg(pid, 'You cannot put more objects in this container.'); return; } const it = src.commit(to); if (it.items && it.items.length) { this.msg(pid, 'Empty the container first.'); return; } bp.items.unshift(it); }
      this.sendInv(pid); return;
    }
  }
  // ---- requests ----
  handle(pid, m) {
    const c = this.world.creatures.get(pid); if (!c || !m) return;
    switch (m.r) {
      case 'step': {
        const d = m.dir | 0; if (d < 0 || d > 7) return;
        if (c.auto) { if (d < 4) for (const g of this.games) if (g.onSteer && g.onSteer(this, c, d)) break; return; }
        if (c.frozen) { this.emit({ t: 'pos', id: pid, x: c.x, y: c.y, seq: m.seq }, pid); return; }
        const now = performance.now();
        if (now < (c.nextMove || 0) - Math.max(90, 2 * (c.spd ? GAME_STEP_MS * c.spd : (this.world.settings.stepMs || STEP_MS)))) { this.emit({ t: 'pos', id: pid, x: c.x, y: c.y, seq: m.seq }, pid); return; }
        const nx = c.x + DXY[d][0], ny = c.y + DXY[d][1];
        for (const g of this.games) if (g.onBump && g.onBump(this, c, nx, ny, d)) break;
        let veto = false; for (const g of this.games) if (g.canStep && g.canStep(this, c, nx, ny) === false) { veto = true; break; }
        if (veto || !this.world.walkable(nx, ny, pid)) { this.emit({ t: 'turn', id: pid, dir: lookDir(d) }); this.emit({ t: 'pos', id: pid, x: c.x, y: c.y, dir: lookDir(d), seq: m.seq }, pid); return; }
        this.autoDoor(nx, ny);
        const base = c.spd ? GAME_STEP_MS * c.spd : (this.world.settings.stepMs || STEP_MS); const dur = Math.round(d < 4 ? base : base * (this.world.settings.diagonalFactor || 1.5));
        c.nextMove = Math.max(now, c.nextMove || 0) + dur;
        this.emit({ t: 'step', id: pid, x: nx, y: ny, dir: lookDir(d), dur, seq: m.seq });
        for (const g of this.games) g.onStep && g.onStep(this, c, nx, ny);
        break;
      }
      case 'steer': { const d = m.dir | 0; if (c.auto && d >= 0 && d < 4) for (const g of this.games) if (g.onSteer && g.onSteer(this, c, d)) break; break; }
      case 'turn': if (m.dir >= 0 && m.dir < 4) this.emit({ t: 'turn', id: pid, dir: m.dir | 0 }); break;
      case 'mv': this.handleMove(pid, c, { from: { k: 'map', x: m.fx, y: m.fy, u: m.u }, to: { k: 'map', x: m.x, y: m.y }, count: m.count || (m.all ? 999 : 1) }); break;
      case 'move': this.handleMove(pid, c, m); break;
      case 'push': {
        const t = this.world.creatures.get(m.id); if (!t || t.id === pid) return;
        if (t.auto || t.frozen || c.frozen || c.auto) { this.msg(pid, 'You cannot push this now.'); return; }
        const dx = m.x - t.x, dy = m.y - t.y; if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) { this.msg(pid, 'You can only push one field.'); return; }
        if (Math.max(Math.abs(c.x - t.x), Math.abs(c.y - t.y)) > (this.world.settings.tibiaRange ? 1 : RANGE)) { this.msg(pid, 'You have to be next to the player.'); return; }
        if (!this.world.walkable(m.x, m.y, t.id)) { this.msg(pid, 'There is not enough room.'); return; }
        const d = DXY.findIndex(v => v[0] === dx && v[1] === dy); const base = this.world.settings.stepMs || STEP_MS;
        t.nextMove = performance.now() + base;
        this.emit({ t: 'step', id: t.id, x: m.x, y: m.y, dir: t.dir, dur: base });
        for (const g of this.games) g.onStep && g.onStep(this, t, m.x, m.y);
        break;
      }
      case 'use': {
        if (m.cid !== undefined) { const o = this.world.creatures.get(m.cid); if (!o) return; if (Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y)) > RANGE) { this.msg(pid, 'This is too far away.'); return; } for (const g of this.games) if (g.onUseCreature && g.onUseCreature(this, c, o)) return; if (m.u === undefined) { this.msg(pid, 'You cannot use this object.'); return; } }
        const t = this.world.tile(m.x, m.y); if (!t) return; const it = t.find(e => e.u === m.u); if (!it) return;
        const remote = it.tag && it.tag.zone && this.games.some(g => g.remoteUse && g.id === it.tag.zone);
        if (!remote && Math.max(Math.abs(c.x - m.x), Math.abs(c.y - m.y)) > RANGE) { this.msg(pid, 'This is too far away.'); return; }
        for (const g of this.games) if (g.onUse && g.onUse(this, c, it, m.x, m.y, m)) return;
        if (it.tag && it.tag.lever) { this.useLever(c, it); return; }
        const other = this.extra.doors && this.extra.doors[it.id];
        if (other) {
          const closing = !!this.world.attr(other).notWalkable;
          if (closing && (this.world.creatureAt(m.x, m.y) || t.some(i => this.world.canMove(i)))) { this.msg(pid, 'There is not enough room.'); return; }
          this.transform(it.u, other); return;
        }
        if (it.text) { this.msg(pid, it.text.replace(/\n/g, ' / '), 'blue'); return; }
        this.msg(pid, 'You cannot use this object.');
        break;
      }
      case 'say': {
        const text = String(m.text || '').slice(0, 255); if (!text.trim()) return;
        if (text.startsWith('/')) { this.command(c, text); return; }
        this.emit({ t: 'say', id: pid, x: c.x, y: c.y, name: c.name, text, color: COLORS.yellow });
        break;
      }
      case 'outfit': { for (const g of this.games) if (g.onOutfit && g.onOutfit(this, c)) return; const name = undefined; this.emit({ t: 'outfit', id: pid, outfit: this.cleanOutfit(m.outfit), name }); this.effect(c.x, c.y, 13); break; }
      case 'asset': {
        if (!this.modern || !['item', 'outfit'].includes(m.kind)) return; const id = m.id | 0;
        const p = this.modern.makePack(m.kind, id); const key = m.kind + id;
        if (!p) { this.emit({ t: 'asset', key, n: 0, miss: true, kind: m.kind, id }, pid); return; }
        const str = JSON.stringify(p); const n = Math.ceil(str.length / 120000);
        for (let i = 0; i < n; i++) this.emit({ t: 'assetpart', key, i, n, s: str.slice(i * 120000, (i + 1) * 120000) }, pid);
        return;
      }
      case 'act': { for (const g of this.games) if (g.onAct && g.onAct(this, c)) return; break; }
      case 'game': for (const g of this.games) if (g.id === m.g && g.onAction) { g.onAction(this, c, m); break; } break;
    }
  }
  useLever(c, it) {
    const { lever } = it.tag; const ids = this.games._ids;
    this.transform(it.u, it.id === ids.lever_l ? ids.lever_r : ids.lever_l);
    const g = this.games.find(g => g.id === lever.game);
    if (g && lever.action && g.actions[lever.action]) g.actions[lever.action](this, c);
  }
  gameByName(n) { n = (n || '').toLowerCase(); return this.games.find(g => g.id === n || (g.aliases || []).includes(n) || g.name.toLowerCase() === n); }
  findPlayer(n) { n = (n || '').toLowerCase(); return [...this.world.creatures.values()].find(p => p.name.toLowerCase() === n) || [...this.world.creatures.values()].find(p => p.name.toLowerCase().startsWith(n)); }
  findItemId(q) {
    q = q.trim().toLowerCase(); if (!q) return null;
    if (/^\d+$/.test(q)) { const sid = parseInt(q); return this.extra.s2c[sid] || null; }
    const names = window._names || {}; let best = null;
    for (const [cid, n] of Object.entries(names)) { const nn = n.toLowerCase().replace(/^(a|an|the) /, ''); if (nn === q) return parseInt(cid); if (!best && nn.startsWith(q)) best = parseInt(cid); }
    return best;
  }
  command(c, text) {
    const parts = text.slice(1).trim().split(/\s+/); const cmd = (parts.shift() || '').toLowerCase();
    const needAdmin = () => { if (!c.admin) { this.msg(c.id, 'Only admins can do that (the host can use /admin <name>).', 'red'); return true; } return false; };
    switch (cmd) {
      case 'help': case 'hilfe': case 'h':
        this.msg(c.id, 'Commands: /goto <game>, /tp <name>, /name <new name>, /roll, /pos, /games, /i <id|name>[, count] (admin), /reset <game|all> (admin), /admin <name> (host), /speed <ms> (admin), /skin <game> <set>, /save (host). ' + this.games.filter(g => g.help).map(g => g.help).join(' · '), 'blue'); return;
      case 'games': case 'spiele': this.msg(c.id, 'Games: ' + this.games.filter(g => g.area || g.spawn).map(g => g.name + ' (' + g.id + ')').join(', '), 'blue'); return;
      case 'pos': this.msg(c.id, `Your position: ${c.x}, ${c.y}, 7`, 'blue'); return;
      case 'name': case 'rename': {
        const n = parts.join(' ').replace(/[^\w äöüÄÖÜß'.-]/g, '').slice(0, 20).trim(); if (!n) { this.msg(c.id, 'Usage: /name <new name>', 'red'); return; }
        if (n === c.name) return; if ([...this.world.creatures.values()].some(o => o.id !== c.id && o.name.toLowerCase() === n.toLowerCase())) { this.msg(c.id, 'This name is already taken.', 'red'); return; }
        const old = c.name; this.emit({ t: 'outfit', id: c.id, outfit: c.outfit, name: n }); this.msgAll(old + ' is now called ' + n + '.', 'green');
        if (this.savedInvs[old] && !this.savedInvs[n]) { this.savedInvs[n] = this.savedInvs[old]; delete this.savedInvs[old]; }
        for (const g of this.games) if (g.id === 'ludo' && g.sync) g.sync(this);
        this.emit({ t: 'renamed', name: n }, c.id); return;
      }
      case 'roll': case 'wuerfel': case 'dice': { const n = 1 + Math.floor(Math.random() * 6); this.sayAt(c.x, c.y, c.name + ' rolled a ' + n + '.'); this.effect(c.x, c.y, 27); return; }
      case 'goto': { const g = this.gameByName(parts.join(' ')); if (!g || !g.spawn) { this.msg(c.id, 'Unknown game. /games lists all.', 'red'); return; } this.teleport(c.id, g.spawn[0], g.spawn[1]); if (g.help) this.msg(c.id, g.help, 'blue'); return; }
      case 'tp': { if (parts.length === 2 && parts.every(v => /^\d+$/.test(v))) { const x = +parts[0], y = +parts[1]; const w = this.world; if (x < w.x0 || y < w.y0 || x >= w.x0 + w.w || y >= w.y0 + w.h) return; const p = this.freeSpot(x, y); if (!this.world.walkable(p[0], p[1])) { this.msg(c.id, 'You cannot go there.'); return; } this.teleport(c.id, p[0], p[1]); return; }
        const t = this.findPlayer(parts.join(' ')); if (!t) { this.msg(c.id, 'Player not found.', 'red'); return; } this.teleport(c.id, t.x, t.y); return; }
      case 'bring': { if (needAdmin()) return; const t = this.findPlayer(parts.join(' ')); if (!t) { this.msg(c.id, 'Player not found.', 'red'); return; } this.teleport(t.id, c.x, c.y); return; }
      case 'admin': {
        if (!this.local || c.id !== this.local.pid) { this.msg(c.id, 'Only the host can make admins.', 'red'); return; }
        const t = this.findPlayer(parts.join(' ')); if (!t) { this.msg(c.id, 'Player not found.', 'red'); return; }
        this.emit({ t: 'admin', id: t.id, v: !t.admin }); this.msgAll(t.name + (t.admin ? ' is now an admin.' : ' is no longer an admin.'), 'green'); return;
      }
      case 'i': case 'item': {
        if (needAdmin()) return;
        const raw = text.slice(cmd.length + 2); const [q, cnt] = raw.split(',');
        const id = this.findItemId(q || ''); if (!id) { this.msg(c.id, 'Item not found. Use the server ID (like on your OT) or a name.', 'red'); return; }
        const dir = DXY[c.dir] || [0, 1]; let tx = c.x + dir[0], ty = c.y + dir[1]; if (!this.world.canDropOn(tx, ty)) { tx = c.x; ty = c.y; }
        this.handleMove(c.id, c, { from: { k: 'new', id }, to: { k: 'map', x: tx, y: ty }, count: parseInt(cnt) || 1 });
        this.effect(tx, ty, 13); return;
      }
      case 'speed': { if (needAdmin()) return; const v = Math.max(30, Math.min(1000, parseInt(parts[0]) || STEP_MS)); this.emit({ t: 'setting', k: 'stepMs', v }); this.emit({ t: 'setting', k: 'stepMsSet', v: true }); this.msgAll('Walking speed: ' + v + ' ms per step.', 'green'); return; }
      case 'tibiarange': { if (needAdmin()) return; const v = !this.world.settings.tibiaRange; this.emit({ t: 'setting', k: 'tibiaRange', v }); this.msgAll('Tibia rules for moving/pushing (must stand next to it): ' + (v ? 'ON' : 'OFF'), 'green'); return; }
      case 'skin': case 'figures': {
        const g = this.gameByName(parts[0]); if (!g || !g.skinSets) { this.msg(c.id, 'Games with figure sets: ' + this.games.filter(x => x.skinSets).map(x => x.id).join(', '), 'red'); return; }
        if (!parts[1]) { this.msg(c.id, g.name + ' figure sets: ' + g.skinSets.map(s => s.id + ' (' + s.name + ')').join(', '), 'blue'); return; }
        if (!g.applySkin(this, parts[1].toLowerCase())) this.msg(c.id, 'Unknown set.', 'red'); return;
      }
      case 'save': { if (window._saveRoom) { window._saveRoom(true); this.msg(c.id, 'Room saved.', 'green'); } return; }
      case 'reset': {
        if (needAdmin()) return;
        const what = (parts[0] || '').toLowerCase();
        const list = ['alle', 'all'].includes(what) ? this.games.filter(g => g.actions && g.actions.reset) : [this.gameByName(what)].filter(g => g && g.actions && g.actions.reset);
        if (!list.length) { this.msg(c.id, 'Reset what? /reset ' + this.games.filter(g => g.actions && g.actions.reset).map(g => g.id).join('|') + '|all', 'red'); return; }
        for (const g of list) g.actions.reset(this, c); return;
      }
    }
    for (const g of this.games) if (g.commands && g.commands[cmd]) { g.commands[cmd](this, c, parts); return; }
    this.msg(c.id, 'Unknown command. Type /help', 'red');
  }
  // ---- persistence ----
  serialize() {
    const invs = { ...this.savedInvs }; for (const [pid, inv] of this.invs) { const c = this.world.creatures.get(pid); if (c) invs[c.name] = inv; }
    const tiles = []; for (const [k, v] of this.world.tiles) tiles.push([k, v]);
    const pos = { ...this.savedPos }; for (const c of this.world.creatures.values()) pos[c.name] = [c.x, c.y];
    return { v: 1, mapVersion: window.MAP_VERSION, saved: Date.now(), tiles, nextUid: this.world.nextUid, settings: this.world.settings, invs, pos, games: Object.fromEntries(this.games.filter(g => g.saveState).map(g => [g.id, g.saveState(this)])) };
  }
  restore(s) {
    if (!s) return false;
    let maxU = 0; for (const inv of Object.values(s.invs || {})) JSON.stringify(inv).replace(/"u":(\d+)/g, (_, u) => { maxU = Math.max(maxU, +u); });
    this.savedInvs = s.invs || {}; this.world.nextUid = Math.max(this.world.nextUid, maxU + 1);
    if (s.mapVersion !== window.MAP_VERSION) { for (const g of this.games) if (g.loadState && g.keepOnMapChange && s.games && s.games[g.id]) { try { g.loadState(this, s.games[g.id]); } catch (e) { } } return 'partial'; }
    this.savedPos = s.pos || {};
    this.world.tiles = new Map(s.tiles); this.world.nextUid = Math.max(this.world.nextUid, s.nextUid || 0); Object.assign(this.world.settings, s.settings || {}); if (!this.world.settings.speedV2) { this.world.settings.stepMsSet = false; this.world.settings.speedV2 = true; } if (!this.world.settings.stepMsSet) this.world.settings.stepMs = STEP_MS; // old saves must not slow everybody down
    for (const g of this.games) if (g.loadState && s.games && s.games[g.id]) { try { g.loadState(this, s.games[g.id]); } catch (e) { console.error(e); } }
    // old saves: reversi used the small mill stones -> bigger centred reversi stones
    for (const t of this.world.tiles.values()) for (const i of t) if (i.tag && i.tag.zone === 'reversi') { if (i.id === 100041) i.id = 100045; else if (i.id === 100042) i.id = 100046; }
    return true;
  }
}
