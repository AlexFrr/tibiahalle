// Host = Schiedsrichter. Prüft alle Aktionen und verteilt Änderungen an alle.
import { DXY, dirFromDelta, lookDir } from './world.js';

export const STEP_MS = 230, DIAG_MS = 345;
const COLORS = { white: '#ffffff', green: '#00ee00', orange: '#f6a731', red: '#ff4040', blue: '#9f9dfd', yellow: '#ffff00' };

export class Host {
  constructor(world, games, spawn) {
    this.world = world; this.games = games; this.spawn = spawn;
    this.conns = new Map(); // pid -> conn
    this.local = null; this.nextPid = 1; this.timers = new Set();
    for (const g of games) g.setup && g.setup(this);
    // Grundzustand merken (für Resets)
    this.baseline = new Map(); for (const [k, t] of world.tiles) this.baseline.set(k, t.map(i => ({ ...i })));
  }
  // ---- Verteilen ----
  emit(op, onlyPid) {
    if (onlyPid === undefined) this.world.apply(op);
    for (const [pid, c] of this.conns) if (onlyPid === undefined || pid === onlyPid) c.send({ op });
    if (this.local && (onlyPid === undefined || onlyPid === this.local.pid)) this.local.sink(op);
  }
  emitBatch(ops) { for (const op of ops) this.world.apply(op); for (const c of this.conns.values()) c.send({ ops }); if (this.local) for (const op of ops) this.local.sink(op); }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
  // ---- Spieler ----
  freeSpot(x, y) { for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (this.world.walkable(x + dx, y + dy)) return [x + dx, y + dy]; return [x, y]; }
  addPlayer(name, outfit, admin) {
    const pid = this.nextPid++; const [x, y] = this.freeSpot(this.spawn[0], this.spawn[1]);
    let n = String(name || 'Spieler').slice(0, 20).trim() || 'Spieler'; const used = new Set([...this.world.creatures.values()].map(c => c.name)); let base = n, i = 2; while (used.has(n)) n = base + ' ' + (i++);
    const c = { id: pid, name: n, x, y, dir: 2, outfit, admin: !!admin, nextMove: 0 };
    return c;
  }
  localJoin(name, outfit, sink) {
    const c = this.addPlayer(name, outfit, true); this.local = { pid: c.id, sink };
    this.emit({ t: 'join', c: this.pub(c) }); this.world.creatures.get(c.id).nextMove = 0;
    sink({ t: 'snap', s: this.world.snapshot(), you: c.id });
    this.emit({ t: 'fx', x: c.x, y: c.y, e: 11 });
    return c.id;
  }
  pub(c) { return { id: c.id, name: c.name, x: c.x, y: c.y, dir: c.dir, outfit: c.outfit, admin: c.admin }; }
  attach(conn) {
    let pid = null;
    conn.onmessage = m => {
      if (pid === null) {
        if (m.r !== 'hello') return;
        if (m.v !== window.GAME_VERSION) { conn.send({ op: { t: 'kick', text: 'Versionen passen nicht: Host hat v' + window.GAME_VERSION + ', du hast v' + m.v + '. Bitte beide das Spiel neu starten (Auto-Update).' } }); return; }
        const c = this.addPlayer(m.name, m.outfit, false); pid = c.id; this.conns.set(pid, conn);
        this.emit({ t: 'join', c: this.pub(c) });
        conn.send({ op: { t: 'snap', s: this.world.snapshot(), you: pid } });
        this.emit({ t: 'fx', x: c.x, y: c.y, e: 11 });
        this.msgAll(c.name + ' ist da.', 'green');
        return;
      }
      try { this.handle(pid, m); } catch (e) { console.error(e); }
    };
    conn.onclose = () => { if (pid !== null) { const c = this.world.creatures.get(pid); this.conns.delete(pid); this.emit({ t: 'leave', id: pid }); if (c) this.msgAll(c.name + ' ist gegangen.', 'green'); for (const g of this.games) g.onLeave && g.onLeave(this, pid); } };
  }
  handleLocal(m) { if (this.local) this.handle(this.local.pid, m); }
  // ---- Meldungen ----
  msg(pid, text, color = 'white') { this.emit({ t: 'msg', text, color: COLORS[color] || color }, pid); }
  msgAll(text, color = 'white') { this.emit({ t: 'msg', text, color: COLORS[color] || color }); }
  sayAt(x, y, text, color = 'orange', name = null) { this.emit({ t: 'say', x, y, text, name, color: COLORS[color] || color }); }
  effect(x, y, e) { this.emit({ t: 'fx', x, y, e }); }
  // ---- Item-API für Spiele ----
  newUid() { return this.world.nextUid++; }
  addItem(x, y, id, extra = {}) { const item = { u: this.newUid(), id, ...extra }; this.emit({ t: 'add', x, y, item }); return item; }
  moveItem(uid, x, y) { const f = this.world.findItem(uid); if (!f) return false; this.emit({ t: 'mv', u: uid, fx: f.x, fy: f.y, x, y }); return true; }
  removeItem(uid) { const f = this.world.findItem(uid); if (f) this.emit({ t: 'rm', x: f.x, y: f.y, u: uid }); }
  transform(uid, id, tag) { const f = this.world.findItem(uid); if (f) this.emit({ t: 'tf', x: f.x, y: f.y, u: uid, id, tag }); }
  teleport(pid, x, y) { const c = this.world.creatures.get(pid); if (!c) return; [x, y] = this.freeSpot(x, y); this.effect(c.x, c.y, 3); this.emit({ t: 'pos', id: pid, x, y }); this.effect(x, y, 11); }
  // Bereich auf Grundzustand zurücksetzen; Items mit tag.zone werden überall entfernt
  resetZone(zone, rect) {
    const ops = [];
    for (const { x, y, item } of this.world.itemsWhere(i => i.tag && i.tag.zone === zone)) ops.push({ t: 'rm', x, y, u: item.u });
    this.emitBatch(ops); const ops2 = [];
    for (let y = rect[1]; y <= rect[3]; y++) for (let x = rect[0]; x <= rect[2]; x++) {
      const b = this.baseline.get(x + ',' + y); if (!b) continue;
      ops2.push({ t: 'tile', x, y, items: b.map(i => ({ ...i })) });
    }
    // gezielt auch getaggte Items außerhalb des Rechtecks (z.B. Vorrat) wiederherstellen
    for (const [k, b] of this.baseline) for (const i of b) if (i.tag && i.tag.zone === zone) {
      const [x, y] = k.split(',').map(Number); if (x >= rect[0] && x <= rect[2] && y >= rect[1] && y <= rect[3]) continue;
      ops2.push({ t: 'tile', x, y, items: b.map(i => ({ ...i })) }); break;
    }
    this.emitBatch(ops2);
  }
  // ---- Anfragen ----
  handle(pid, m) {
    const c = this.world.creatures.get(pid); if (!c) return;
    switch (m.r) {
      case 'step': {
        const d = m.dir; if (d < 0 || d > 7) return;
        const now = performance.now();
        if (now < (c.nextMove || 0) - 80) { this.emit({ t: 'pos', id: pid, x: c.x, y: c.y, seq: m.seq }, pid); return; }
        const nx = c.x + DXY[d][0], ny = c.y + DXY[d][1];
        for (const g of this.games) if (g.onBump && g.onBump(this, c, nx, ny, d)) break;
        if (!this.world.walkable(nx, ny, pid)) { this.emit({ t: 'turn', id: pid, dir: lookDir(d) }); this.emit({ t: 'pos', id: pid, x: c.x, y: c.y, dir: lookDir(d), seq: m.seq }, pid); return; }
        const dur = d < 4 ? STEP_MS : DIAG_MS; c.nextMove = Math.max(now, c.nextMove || 0) + dur;
        this.emit({ t: 'step', id: pid, x: nx, y: ny, dir: lookDir(d), dur, seq: m.seq });
        for (const g of this.games) g.onStep && g.onStep(this, c, nx, ny);
        break;
      }
      case 'turn': if (m.dir >= 0 && m.dir < 4) this.emit({ t: 'turn', id: pid, dir: m.dir }); break;
      case 'mv': {
        const t = this.world.tile(m.fx, m.fy); if (!t) return; const it = t.find(e => e.u === m.u); if (!it || !this.world.isMovable(it.id)) return;
        if (Math.max(Math.abs(c.x - m.fx), Math.abs(c.y - m.fy)) > 9) { this.msg(pid, 'Zu weit weg.', 'white'); return; }
        if (!this.world.canDropOn(m.x, m.y)) { this.msg(pid, 'Dort kannst du nichts hinlegen.', 'white'); return; }
        if (m.fx === m.x && m.fy === m.y) return;
        for (const g of this.games) if (g.onMove && g.onMove(this, c, it, m) === false) return;
        const a = this.world.attr(it.id); const cnt = it.n || 1;
        const tgt = this.world.tile(m.x, m.y); const top = tgt && tgt[tgt.length - 1];
        const canMerge = a.stackable && top && top.id === it.id && (top.n || 1) < 100 && !(it.tag && it.tag.color) && !(top.tag && top.tag.color);
        const k = Math.max(1, Math.min(cnt, parseInt(m.count) || (m.all ? cnt : 1)));
        if (a.stackable && k < cnt) { // Teil vom Stapel nehmen
          this.emit({ t: 'cnt', x: m.fx, y: m.fy, u: it.u, n: cnt - k });
          if (canMerge) this.emit({ t: 'cnt', x: m.x, y: m.y, u: top.u, n: (top.n || 1) + k });
          else { const ni = { u: this.newUid(), id: it.id }; if (k > 1) ni.n = k; if (it.tag) ni.tag = { zone: it.tag.zone }; this.emit({ t: 'add', x: m.x, y: m.y, item: ni }); }
        } else if (canMerge) {
          this.emit({ t: 'rm', x: m.fx, y: m.fy, u: it.u }); this.emit({ t: 'cnt', x: m.x, y: m.y, u: top.u, n: Math.min(100, (top.n || 1) + cnt) });
        } else this.emit({ t: 'mv', u: m.u, fx: m.fx, fy: m.fy, x: m.x, y: m.y });
        for (const g of this.games) g.afterMove && g.afterMove(this, c, it, m);
        break;
      }
      case 'use': {
        const t = this.world.tile(m.x, m.y); if (!t) return; const it = t.find(e => e.u === m.u); if (!it) return;
        if (Math.max(Math.abs(c.x - m.x), Math.abs(c.y - m.y)) > 9) { this.msg(pid, 'Zu weit weg.'); return; }
        for (const g of this.games) if (g.onUse && g.onUse(this, c, it, m.x, m.y)) return;
        if (it.tag && it.tag.lever) { this.useLever(c, it, m.x, m.y); return; }
        break;
      }
      case 'say': {
        const text = String(m.text || '').slice(0, 255); if (!text.trim()) return;
        if (text.startsWith('/')) { this.command(c, text); return; }
        this.emit({ t: 'say', id: pid, x: c.x, y: c.y, name: c.name, text, color: COLORS.yellow });
        break;
      }
      case 'outfit': { const name = m.name ? String(m.name).slice(0, 20) : undefined; this.emit({ t: 'outfit', id: pid, outfit: m.outfit, name }); break; }
    }
  }
  useLever(c, it, x, y) {
    const lv = this.world.attr(it.id); const { lever } = it.tag;
    // Hebel umlegen (links <-> rechts)
    const ids = this.games._ids; this.transform(it.u, it.id === ids.lever_l ? ids.lever_r : ids.lever_l);
    const g = this.games.find(g => g.id === lever.game);
    if (g && lever.action) g.actions[lever.action](this, c);
  }
  gameByName(n) { n = (n || '').toLowerCase(); return this.games.find(g => g.id === n || (g.aliases || []).includes(n)); }
  command(c, text) {
    const parts = text.slice(1).trim().split(/\s+/); const cmd = (parts.shift() || '').toLowerCase();
    const needAdmin = () => { if (!c.admin) { this.msg(c.id, 'Nur Admins dürfen das. (Host kann /admin <Name>)', 'red'); return true; } return false; };
    switch (cmd) {
      case 'hilfe': case 'help': case 'h':
        this.msg(c.id, 'Befehle: /goto <spiel>, /tp <name>, /wuerfel, /pos, /spiele, /reset <spiel|alle> (Admin), /admin <name> (Host), ' + this.games.filter(g => g.help).map(g => g.help).join(', '), 'blue'); return;
      case 'spiele': this.msg(c.id, 'Spiele: ' + this.games.filter(g => g.area).map(g => g.name + ' (' + g.id + ')').join(', '), 'blue'); return;
      case 'pos': this.msg(c.id, `Position: ${c.x}, ${c.y}, 7`, 'blue'); return;
      case 'wuerfel': case 'roll': { const n = 1 + Math.floor(Math.random() * 6); this.sayAt(c.x, c.y, c.name + ' würfelt eine ' + n + '.'); this.effect(c.x, c.y, 26); return; }
      case 'goto': { const g = this.gameByName(parts[0]); if (!g || !g.spawn) { this.msg(c.id, 'Unbekanntes Spiel. /spiele zeigt alle.', 'red'); return; } this.teleport(c.id, g.spawn[0], g.spawn[1]); return; }
      case 'tp': { const n = parts.join(' ').toLowerCase(); const t = [...this.world.creatures.values()].find(p => p.name.toLowerCase().startsWith(n)); if (!t) { this.msg(c.id, 'Spieler nicht gefunden.', 'red'); return; } this.teleport(c.id, t.x, t.y); return; }
      case 'admin': {
        if (!this.local || c.id !== this.local.pid) { this.msg(c.id, 'Nur der Host kann Admins ernennen.', 'red'); return; }
        const n = parts.join(' ').toLowerCase(); const t = [...this.world.creatures.values()].find(p => p.name.toLowerCase().startsWith(n)); if (!t) { this.msg(c.id, 'Spieler nicht gefunden.', 'red'); return; }
        this.emit({ t: 'admin', id: t.id, v: !t.admin }); this.msgAll(t.name + (t.admin ? ' ist jetzt Admin.' : ' ist kein Admin mehr.'), 'green'); return;
      }
      case 'reset': {
        if (needAdmin()) return;
        const what = (parts[0] || '').toLowerCase();
        const list = what === 'alle' || what === 'all' ? this.games.filter(g => g.actions && g.actions.reset) : [this.gameByName(what)].filter(Boolean);
        if (!list.length) { this.msg(c.id, 'Was zurücksetzen? /reset ' + this.games.filter(g => g.actions && g.actions.reset).map(g => g.id).join('|') + '|alle', 'red'); return; }
        for (const g of list) g.actions.reset(this, c); return;
      }
    }
    for (const g of this.games) if (g.commands && g.commands[cmd]) { g.commands[cmd](this, c, parts); return; }
    this.msg(c.id, 'Unbekannter Befehl. /hilfe', 'red');
  }
}
