// More arcade games: Memory, Minesweeper, Checkers, Gomoku, Bomberman, Tag
import { put, lever, inRect, tagZone, setupSkins, freeNear } from './common.js';
import { STONE_SETS } from './boards.js';
import { CUSTOM } from '../custom.js';
import { DXY } from '../world.js';

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const tileItems = (host, x, y) => host.world.tile(x, y) || [];
// remove every item of a zone inside rect and return nothing
function clearZone(host, zone) { const ops = []; for (const { x, y, item } of host.world.itemsWhere(i => i.tag && i.tag.zone === zone)) ops.push({ t: 'rm', x, y, u: item.u }); host.emitBatch(ops); }

// ======================= MEMORY =======================
// Tibia items as pictures (client ids are looked up via server ids at setup)
const MEM_SIDS = [2160, 2472, 2400, 2421, 2128, 2646, 2195, 2498, 2523, 2475, 2127, 2470];
export const memory = {
  id: 'memory', name: 'Memory', aliases: ['pairs'], actions: {}, help: 'Memory: flip two cards, find the pairs. Works from anywhere via the games list.', remoteUse: true, mapWindow: 'memory',
  setup(host) {
    const L = host.layout.memory; this.area = L.area; this.spawn = L.spawn;
    this.pics = MEM_SIDS.map(s => host.extra.s2c[s]).filter(Boolean);
    lever(host, this.area[2] + 2, this.area[1], 'memory', 'reset', 'Reset Memory (shuffle)');
    this.actions.reset = (host, c) => this.deal(host, c);
    this.deal(host, null, true);
  },
  deal(host, c, direct) {
    const [x0, y0, x1, y1] = this.area; const cells = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells.push([x, y]);
    const pairs = shuffle([...this.pics.slice(0, cells.length / 2), ...this.pics.slice(0, cells.length / 2)]);
    this.cards = new Map(); this.open = []; this.lock = false; this.found = 0; this.score = {};
    if (direct) { cells.forEach(([x, y], i) => { const it = put(host.world, x, y, CUSTOM.mem_back, { tag: { zone: 'memory', card: true }, fix: 1 }); this.cards.set(it.u, { pic: pairs[i], done: false }); }); return; }
    clearZone(host, 'memory');
    cells.forEach(([x, y], i) => { const it = host.addItem(x, y, CUSTOM.mem_back, { tag: { zone: 'memory', card: true }, fix: 1 }); this.cards.set(it.u, { pic: pairs[i], done: false }); });
    host.msgAll('Memory has been shuffled' + (c ? ' by ' + c.name : '') + '.', 'green');
  },
  onUse(host, c, it, x, y) {
    if (!it.tag || it.tag.zone !== 'memory' || !it.tag.card) return false;
    const card = this.cards.get(it.u); if (!card || card.done || this.lock || this.open.includes(it.u)) return true;
    host.transform(it.u, card.pic); host.effect(x, y, 13); this.open.push(it.u);
    if (this.open.length === 2) {
      const [a, b] = this.open.map(u => this.cards.get(u));
      if (a.pic === b.pic) {
        a.done = b.done = true; this.open = []; this.found++; this.score[c.name] = (this.score[c.name] || 0) + 1;
        host.sayAt(x, y, c.name + ' found a pair! (' + this.score[c.name] + ')', 'green');
        if (this.found * 2 >= this.cards.size) { const best = Object.entries(this.score).sort((p, q) => q[1] - p[1]); host.msgAll('Memory finished! ' + best.map(([n, s]) => n + ': ' + s).join(', '), 'green'); }
      } else {
        this.lock = true; const open = this.open;
        host.later(1300, () => { for (const u of open) host.transform(u, CUSTOM.mem_back); this.open = []; this.lock = false; });
      }
    }
    return true;
  },
};

// ======================= MINESWEEPER =======================
export const mines = {
  id: 'mines', name: 'Minesweeper', aliases: ['minesweeper', 'mine'], actions: {}, help: 'Minesweeper: right-click = open, Ctrl+right-click or /flag = flag',
  setup(host) {
    const L = host.layout.mines; this.area = L.area; this.spawn = L.spawn; this.mineCount = 14;
    lever(host, this.area[2] + 2, this.area[1], 'mines', 'reset', 'New Minesweeper field');
    this.actions.reset = (host, c) => this.newField(host, c);
    this.newField(host, null, true);
  },
  newField(host, c, direct) {
    const [x0, y0, x1, y1] = this.area; this.state = new Map(); this.mines = null; this.over = false; this.opened = 0;
    if (!direct) clearZone(host, 'mines');
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const extraI = { tag: { zone: 'mines', cell: true }, fix: 1 };
      const it = direct ? put(host.world, x, y, CUSTOM.mine_cover, extraI) : host.addItem(x, y, CUSTOM.mine_cover, extraI);
      this.state.set(x + ',' + y, { u: it.u, open: false, flag: false });
    }
    if (!direct) host.msgAll('New Minesweeper field' + (c ? ' (' + c.name + ')' : '') + ' – ' + this.mineCount + ' mines.', 'green');
  },
  placeMines(sx, sy) {
    const [x0, y0, x1, y1] = this.area; const cells = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Math.abs(x - sx) > 1 || Math.abs(y - sy) > 1) cells.push(x + ',' + y);
    this.mines = new Set(shuffle(cells).slice(0, this.mineCount));
  },
  count(x, y) { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && this.mines.has((x + dx) + ',' + (y + dy))) n++; return n; },
  reveal(host, x, y, ops) {
    const s = this.state.get(x + ',' + y); if (!s || s.open || s.flag) return; s.open = true; this.opened++;
    const n = this.count(x, y); ops.push({ t: 'tf', x, y, u: s.u, id: n ? CUSTOM.mine_n1 + n - 1 : CUSTOM.mine_open });
    if (!n) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) this.reveal(host, x + dx, y + dy, ops);
  },
  onUse(host, c, it, x, y, m) {
    if (!it.tag || it.tag.zone !== 'mines') return false;
    const s = this.state.get(x + ',' + y); if (!s || s.open || this.over) return true;
    if (m && m.alt) { game_flag(host, c, x, y); return true; }
    if (s.flag) { s.flag = false; host.transform(s.u, CUSTOM.mine_cover); return true; }
    if (!this.mines) this.placeMines(x, y);
    if (this.mines.has(x + ',' + y)) {
      this.over = true; host.effect(x, y, 6); host.sayAt(x, y, 'BOOM! ' + c.name + ' stepped on a mine.', 'red');
      const ops = []; for (const k of this.mines) { const st = this.state.get(k); const [mx, my] = k.split(',').map(Number); ops.push({ t: 'tf', x: mx, y: my, u: st.u, id: CUSTOM.mine_bomb }); }
      host.emitBatch(ops); return true;
    }
    const ops = []; this.reveal(host, x, y, ops); host.emitBatch(ops);
    if (this.opened >= this.state.size - this.mineCount) { this.over = true; host.sayAt(x, y, 'Minefield cleared! Well done ' + c.name + '!', 'green'); host.effect(x, y, 30); }
    return true;
  },
  commands: { flag(host, c) { const d = DXY[c.dir]; game_flag(host, c, c.x + d[0], c.y + d[1]); } },
};
function game_flag(host, c, x, y) { const s = mines.state.get(x + ',' + y); if (!s || s.open || mines.over) { host.msg(c.id, 'Look at a hidden field to flag it.'); return; } s.flag = !s.flag; host.transform(s.u, s.flag ? CUSTOM.mine_flag : CUSTOM.mine_cover); }
mines.flagAt = game_flag;

// ======================= CHECKERS =======================
export const dame = {
  id: 'dame', name: 'Checkers', aliases: ['checkers', 'draughts'], actions: {}, help: 'Checkers: drag the pieces, right-click = crown/uncrown',
  setup(host) {
    const L = host.layout.dame; this.area = L.area; this.spawn = L.spawn; const [x0, y0] = this.area;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      if ((x + y) % 2 === 0) continue;
      if (y < 3) put(host.world, x0 + x, y0 + y, CUSTOM.dame_r, { tag: { zone: 'dame' } });
      if (y > 4) put(host.world, x0 + x, y0 + y, CUSTOM.dame_w, { tag: { zone: 'dame' } });
    }
    lever(host, this.area[2] + 2, this.area[1], 'dame', 'reset', 'Reset Checkers');
    this.actions.reset = (host, c) => { host.resetZone('dame', this.area); host.msgAll('Checkers has been reset.', 'green'); };
    const ti = host.games._ids;
    setupSkins(host, this, [{ id: 'discs', name: 'Discs', ids: { w: CUSTOM.dame_w, r: CUSTOM.dame_r, wk: CUSTOM.dame_wk, rk: CUSTOM.dame_rk } }, { id: 'chess', name: 'Chess pawns & kings', ids: { w: ti.w_pawn, r: ti.b_pawn, wk: ti.w_king, rk: ti.b_king } }]);
  },
  onUse(host, c, it) {
    if (!it.tag || it.tag.zone !== 'dame') return false; const k = this.kindOf(it.id); if (!k) return false;
    host.transform(it.u, this.cur({ w: 'wk', wk: 'w', r: 'rk', rk: 'r' }[k])); return true;
  },
};

// ======================= GOMOKU =======================
export const gomoku = {
  id: 'gomoku', name: 'Five in a Row (Gomoku)', aliases: ['gomoku', 'five'], actions: {}, help: 'How to play Five in a Row: 2 players, one takes the WHITE stones, the other the BLACK stones (piles below the board). Take turns dragging one stone onto the board. The first to get 5 of their own stones in an unbroken line – across, down or diagonal – wins. Like Tic-Tac-Toe, just on a big board and with 5.',
  setup(host) {
    const L = host.layout.gomoku; this.area = L.area; this.spawn = L.spawn;
    put(host.world, this.area[0] + 2, this.area[3] + 1, CUSTOM.mill_white, { n: 100, tag: { zone: 'gomoku' } });
    put(host.world, this.area[2] - 2, this.area[3] + 1, CUSTOM.mill_black, { n: 100, tag: { zone: 'gomoku' } });
    lever(host, this.area[2], this.area[3] + 1, 'gomoku', 'reset', 'Reset Five in a Row');
    setupSkins(host, this, STONE_SETS(S => host.extra.s2c[S]));
    this.actions.reset = (host, c) => { host.resetZone('gomoku', this.area); host.msgAll('Five in a Row has been reset.', 'green'); };
  },
  stoneAt(host, x, y) { const t = host.world.tile(x, y); if (!t) return 0; for (const i of t) if (i.tag && i.tag.zone === 'gomoku' && this.kindOf(i.id)) return this.kindOf(i.id); return 0; },
  onMove(host, c, it, m) { if (inRect(this.area, m.x, m.y) && this.kindOf(it.id)) { m.count = 1; if (this.stoneAt(host, m.x, m.y)) { host.msg(c.id, 'There is already a stone.'); return false; } } return true; },
  afterMove(host, c, it, m) {
    if (!inRect(this.area, m.x, m.y)) return; const id = this.stoneAt(host, m.x, m.y); if (!id) return;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let n = 1; for (const s of [1, -1]) { let k = 1; while (this.stoneAt(host, m.x + dx * k * s, m.y + dy * k * s) === id) { n++; k++; } }
      if (n >= 5) { host.sayAt(m.x, m.y, (id === 'w' ? 'White' : 'Black') + ' has five in a row! ' + c.name + ' wins!', 'green'); host.effect(m.x, m.y, 30); return; }
    }
  },
};

// ======================= BOMBERMAN =======================
export const bomber = {
  id: 'bomber', name: 'Bomberman', aliases: ['bomb', 'bomberman'], actions: {}, help: 'Bomberman: press SPACE in the arena to drop a bomb',
  setup(host) {
    const L = host.layout.bomber; this.area = L.area; this.spawn = L.spawn; this.door = L.door; this.crate = host.extra.s2c[1739]; this.bombs = new Map(); this.running = false;
    lever(host, this.door[0] + 2, this.door[1] + 1, 'bomber', 'reset', 'Start a new Bomberman round');
    this.actions.reset = (host, c) => this.newRound(host, c);
    this.fillCrates(host, true);
  },
  isPillar(host, x, y) { return tileItems(host, x, y).some(i => host.world.attr(i.id).notWalkable && !(i.tag && i.tag.crate)); },
  fillCrates(host, direct) {
    const [x0, y0, x1, y1] = this.area; const ops = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const corner = (x - x0 <= 1 && y - y0 <= 1) || (x1 - x <= 1 && y - y0 <= 1) || (x - x0 <= 1 && y1 - y <= 1) || (x1 - x <= 1 && y1 - y <= 1) || (Math.abs(x - this.door[0]) <= 1 && y1 - y <= 1);
      if (corner || this.isPillar(host, x, y) || Math.random() < 0.35) continue;
      if (direct) put(host.world, x, y, this.crate, { tag: { zone: 'bomber', crate: true }, fix: 1, block: 1 });
      else ops.push({ t: 'add', x, y, item: { u: host.newUid(), id: this.crate, tag: { zone: 'bomber', crate: true }, fix: 1, block: 1 } });
    }
    if (ops.length) host.emitBatch(ops);
  },
  newRound(host, c) {
    for (const b of this.bombs.values()) clearTimeout(b.timer); this.bombs.clear();
    clearZone(host, 'bomber'); this.fillCrates(host, false); this.running = true;
    const corners = [[this.area[0], this.area[1]], [this.area[2], this.area[1]], [this.area[0], this.area[3]], [this.area[2], this.area[3]]];
    const inArena = [...host.world.creatures.values()].filter(p => inRect([this.area[0] - 1, this.area[1] - 1, this.area[2] + 1, this.area[3] + 1], p.x, p.y) || Math.max(Math.abs(p.x - this.spawn[0]), Math.abs(p.y - this.spawn[1])) <= 4);
    inArena.forEach((p, i) => host.teleport(p.id, ...corners[i % 4]));
    this.alive = new Set(inArena.map(p => p.id));
    host.msgAll('Bomberman: new round' + (c ? ' started by ' + c.name : '') + '! Players near the arena were teleported in. SPACE = drop a bomb.', 'green');
  },
  onAct(host, c) {
    if (!inRect(this.area, c.x, c.y)) return false;
    const key = c.x + ',' + c.y; if (this.bombs.has(key)) return true;
    const mine = [...this.bombs.values()].filter(b => b.owner === c.id).length; if (mine >= 2) { host.msg(c.id, 'You can only have 2 bombs at once.'); return true; }
    const it = host.addItem(c.x, c.y, CUSTOM.bomb, { tag: { zone: 'bomber', bomb: true }, fix: 1, block: 1 });
    const b = { u: it.u, x: c.x, y: c.y, owner: c.id, timer: null }; this.bombs.set(key, b);
    b.timer = host.later(2200, () => this.explode(host, b));
    return true;
  },
  explode(host, b) {
    if (!this.bombs.has(b.x + ',' + b.y)) return; this.bombs.delete(b.x + ',' + b.y); host.removeItem(b.u);
    const cells = [[b.x, b.y]];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= 2; k++) {
      const x = b.x + dx * k, y = b.y + dy * k; if (!inRect(this.area, x, y) || this.isPillar(host, x, y)) break;
      cells.push([x, y]); const crate = tileItems(host, x, y).find(i => i.tag && i.tag.crate); if (crate) { host.removeItem(crate.u); break; }
    }
    const owner = host.world.creatures.get(b.owner);
    for (const [x, y] of cells) {
      host.effect(x, y, 7);
      const ob = this.bombs.get(x + ',' + y); if (ob) { clearTimeout(ob.timer); host.later(80, () => this.explode(host, ob)); }
      for (const p of host.world.creatures.values()) if (p.x === x && p.y === y) {
        host.sayAt(x, y, p.name + ' was blown up' + (owner && owner.id !== p.id ? ' by ' + owner.name : '') + '!', 'red');
        host.teleport(p.id, this.spawn[0], this.spawn[1]); if (this.alive) this.alive.delete(p.id);
      }
    }
    if (this.running && this.alive && this.alive.size <= 1) {
      this.running = false; const w = [...this.alive].map(id => host.world.creatures.get(id)).filter(Boolean)[0];
      host.msgAll(w ? w.name + ' wins Bomberman!' : 'Bomberman: nobody survived!', 'green'); if (w) host.effect(w.x, w.y, 30);
    }
  },
  onLeave(host, pid) { if (this.alive) this.alive.delete(pid); },
};

// ======================= TAG (catch) =======================
export const tag = {
  id: 'tag', name: 'Tag (catch me)', aliases: ['fangen', 'catch'], actions: {}, noReset: true, help: '/tag start, /tag stop – the tagged player has to touch someone else',
  setup(host) { const L = host.layout.tag; this.area = L.area; this.spawn = L.spawn; this.it = null; this.timer = null; this.fx = null; this.lastPass = 0; },
  start(host, c) {
    const players = [...host.world.creatures.values()]; if (players.length < 2) { host.msg(c.id, 'You need at least 2 players.'); return; }
    this.stop(host, true); this.it = players[Math.floor(Math.random() * players.length)].id; this.end = Date.now() + 90000;
    host.msgAll('TAG started! ' + host.world.creatures.get(this.it).name + ' is IT – run away! (90 seconds)', 'green');
    this.fx = setInterval(() => { const p = host.world.creatures.get(this.it); if (!p) { this.stop(host); return; } host.effect(p.x, p.y, 16); if (Date.now() > this.end) { host.msgAll('TAG is over – ' + p.name + ' was IT at the end and loses!', 'orange'); this.stop(host, true); } }, 700);
  },
  stop(host, silent) { if (this.fx) clearInterval(this.fx); this.fx = null; if (this.it && !silent) host.msgAll('TAG stopped.', 'green'); this.it = null; },
  touch(host, a, b) {
    if (!this.it || a.id !== this.it || Date.now() - this.lastPass < 1200) return;
    this.it = b.id; this.lastPass = Date.now(); host.sayAt(b.x, b.y, b.name + ' is IT now!', 'red'); host.effect(b.x, b.y, 7);
  },
  onBump(host, c, nx, ny) { const o = host.world.creatureAt(nx, ny, c.id); if (o) this.touch(host, c, o); return false; },
  onStep(host, c, x, y) { for (const [dx, dy] of DXY) { const o = host.world.creatureAt(x + dx, y + dy, c.id); if (o && this.it === c.id) { this.touch(host, c, o); break; } } },
  onLeave(host, pid) { if (this.it === pid) this.stop(host); },
  commands: { tag(host, c, args) { const a = (args[0] || 'start').toLowerCase(); if (a === 'stop') tag.stop(host); else tag.start(host, c); } },
};

export default [memory, mines, dame, gomoku, bomber, tag];
