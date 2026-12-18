// Weltzustand (identisch bei Host und Clients). Änderungen nur über apply(op).
export const DIRS = { N: 0, E: 1, S: 2, W: 3 };
export const DXY = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]; // N E S W NE SE SW NW
export function dirFromDelta(dx, dy) { for (let i = 0; i < 8; i++) if (DXY[i][0] === dx && DXY[i][1] === dy) return i; return -1; }
export function lookDir(d) { return d < 4 ? d : (d === 4 || d === 5 ? 1 : 3); }

export class World {
  constructor(things) {
    this.things = things; this.tiles = new Map(); this.creatures = new Map(); this.nextUid = 1;
    this.settings = {}; this.x0 = 0; this.y0 = 0; this.w = 0; this.h = 0;
  }
  key(x, y) { return x + ',' + y; }
  tile(x, y) { return this.tiles.get(x + ',' + y); }
  loadMap(map) {
    this.x0 = map.x0; this.y0 = map.y0; this.w = map.w; this.h = map.h;
    for (let i = 0; i < map.tiles.length; i++) {
      const t = map.tiles[i]; if (!t) continue;
      const x = map.x0 + (i % map.w), y = map.y0 + Math.floor(i / map.w);
      this.tiles.set(x + ',' + y, t.map(e => typeof e === 'number' ? { u: this.nextUid++, id: e } : { u: this.nextUid++, ...e }));
    }
  }
  snapshot() {
    const tiles = []; for (const [k, v] of this.tiles) tiles.push([k, v]);
    return { tiles, creatures: [...this.creatures.values()].map(c => ({ ...c, walk: null })), nextUid: this.nextUid, settings: this.settings, bounds: [this.x0, this.y0, this.w, this.h] };
  }
  loadSnapshot(s) {
    this.tiles = new Map(s.tiles); this.creatures = new Map(s.creatures.map(c => [c.id, c])); this.nextUid = s.nextUid; this.settings = s.settings || {};
    [this.x0, this.y0, this.w, this.h] = s.bounds;
  }
  // --- Abfragen ---
  attr(id) { return this.things.attr(id); }
  hasGround(t) { return t && t.some(i => this.attr(i.id).ground); }
  blocksWalk(t) { return !t || !this.hasGround(t) || t.some(i => i.block || (!i.ad && this.attr(i.id).notWalkable)); } // i.ad = door that opens by itself
  creatureAt(x, y, exceptId) { for (const c of this.creatures.values()) if (c.x === x && c.y === y && c.id !== exceptId) return c; return null; }
  walkable(x, y, exceptId) { return !this.blocksWalk(this.tile(x, y)) && !this.creatureAt(x, y, exceptId); }
  isMovable(id) { const a = this.attr(id); return !(a.ground || a.groundBorder || a.onBottom || a.onTop || a.notMoveable); }
  canMove(it) { return !!it && !it.fix && this.isMovable(it.id); }
  topMovable(x, y) { const t = this.tile(x, y); if (!t) return null; for (let i = t.length - 1; i >= 0; i--) if (this.canMove(t[i])) return t[i]; return null; }
  topUsable(x, y) { const t = this.tile(x, y); if (!t) return null; for (let i = t.length - 1; i >= 0; i--) { const a = this.attr(t[i].id); if (!a.ground && !a.groundBorder) return t[i]; } return t[t.length - 1] || null; }
  canDropOn(x, y) { const t = this.tile(x, y); if (!this.hasGround(t)) return false; return !t.some(i => { const a = this.attr(i.id); return a.onBottom && a.notWalkable && !a.hangable; }); }
  findItem(uid) { for (const [k, t] of this.tiles) { const i = t.findIndex(e => e.u === uid); if (i >= 0) { const [x, y] = k.split(',').map(Number); return { x, y, item: t[i], index: i }; } } return null; }
  itemsWhere(fn) { const out = []; for (const [k, t] of this.tiles) for (const it of t) if (fn(it)) { const [x, y] = k.split(',').map(Number); out.push({ x, y, item: it }); } return out; }
  // --- Änderungen ---
  apply(op) {
    switch (op.t) {
      case 'mv': { // Item verschieben
        const src = this.tile(op.fx, op.fy); if (!src) return false; const i = src.findIndex(e => e.u === op.u); if (i < 0) return false;
        const [it] = src.splice(i, 1); let dst = this.tile(op.x, op.y); if (!dst) { dst = []; this.tiles.set(op.x + ',' + op.y, dst); }
        dst.push(it); return true;
      }
      case 'add': { let t = this.tile(op.x, op.y); if (!t) { t = []; this.tiles.set(op.x + ',' + op.y, t); } t.push(op.item); this.nextUid = Math.max(this.nextUid, op.item.u + 1); return true; }
      case 'rm': { const t = this.tile(op.x, op.y); if (!t) return false; const i = t.findIndex(e => e.u === op.u); if (i >= 0) t.splice(i, 1); return true; }
      case 'tf': { const t = this.tile(op.x, op.y); if (!t) return false; const it = t.find(e => e.u === op.u); if (it) { it.id = op.id; if (op.tag !== undefined) it.tag = op.tag; } return true; }
      case 'cnt': { const t = this.tile(op.x, op.y); const it = t && t.find(e => e.u === op.u); if (it) it.n = op.n; return true; }
      case 'tile': { this.tiles.set(op.x + ',' + op.y, op.items.map(e => ({ ...e }))); for (const e of op.items) this.nextUid = Math.max(this.nextUid, e.u + 1); return true; }
      case 'join': this.creatures.set(op.c.id, { ...op.c }); return true;
      case 'leave': this.creatures.delete(op.id); return true;
      case 'step': { const c = this.creatures.get(op.id); if (!c) return false; const now = performance.now(); let start = now, prev = null; const w = c.walk; if (w && Math.abs(w.fx - c.x) <= 1 && Math.abs(w.fy - c.y) <= 1) { const end = w.start + w.dur; if (end > now - 25 && end - now < (op.dur || 200)) { start = end; if (end > now) prev = { fx: w.fx, fy: w.fy, start: w.start, dur: w.dur }; } } c.walk = { fx: c.x, fy: c.y, start, dur: op.dur, prev }; c.x = op.x; c.y = op.y; c.dir = op.dir; return true; }
      case 'pos': { const c = this.creatures.get(op.id); if (!c) return false; c.x = op.x; c.y = op.y; c.walk = null; if (op.dir !== undefined) c.dir = op.dir; return true; }
      case 'turn': { const c = this.creatures.get(op.id); if (c) c.dir = op.dir; return true; }
      case 'outfit': { const c = this.creatures.get(op.id); if (c) { c.outfit = op.outfit; if (op.name) c.name = op.name; } return true; }
      case 'setting': this.settings[op.k] = op.v; return true;
      case 'cflag': { const c = this.creatures.get(op.id); if (c) { if (op.v === null || op.v === undefined) delete c[op.k]; else c[op.k] = op.v; } return true; }
      case 'admin': { const c = this.creatures.get(op.id); if (c) c.admin = op.v; return true; }
    }
    return false;
  }
}

// A*-Pfadsuche (8 Richtungen), gibt Liste von Richtungen zurück
export function findPath(world, sx, sy, tx, ty, selfId, maxNodes = 4000) {
  if (sx === tx && sy === ty) return [];
  const goalBlocked = !world.walkable(tx, ty, selfId);
  const k = (x, y) => x * 100000 + y; const open = [[0, sx, sy]]; const g = new Map([[k(sx, sy), 0]]); const prev = new Map(); let n = 0;
  const h = (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty));
  while (open.length && n++ < maxNodes) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, x, y] = open.splice(bi, 1)[0];
    if ((x === tx && y === ty) || (goalBlocked && h(x, y) === 1)) {
      const dirs = []; let cx = x, cy = y; while (cx !== sx || cy !== sy) { const p = prev.get(k(cx, cy)); dirs.unshift(p[2]); cx = p[0]; cy = p[1]; } return dirs;
    }
    for (let d = 0; d < 8; d++) {
      const nx = x + DXY[d][0], ny = y + DXY[d][1];
      if (!world.walkable(nx, ny, selfId)) continue;
      const cost = g.get(k(x, y)) + (d < 4 ? 10 : 15); const kk = k(nx, ny);
      if (g.has(kk) && g.get(kk) <= cost) continue;
      g.set(kk, cost); prev.set(kk, [x, y, d]); open.push([cost + h(nx, ny) * 10, nx, ny]);
    }
  }
  return null;
}
