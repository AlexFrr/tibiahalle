// Outdoor games: Fishing, Maze race, Race track, Snake/Tron
import { inRect, lever, put } from './common.js';
import { CUSTOM, TRAIL_COLORS } from '../custom.js';
import { DXY } from '../world.js';

const near = (c, p, r) => Math.max(Math.abs(c.x - p[0]), Math.abs(c.y - p[1])) <= r;
const players = host => [...host.world.creatures.values()];
function countdown(host, ids, x, y, done) {
  for (const id of ids) host.setFlag(id, 'frozen', true);
  [3, 2, 1].forEach((n, i) => host.later(i * 1000, () => host.sayAt(x, y, String(n), 'orange')));
  host.later(3000, () => { host.sayAt(x, y, 'GO!', 'red'); for (const id of ids) host.setFlag(id, 'frozen', null); done(); });
}
const fmt = ms => (ms / 1000).toFixed(1) + ' s';

// =================== FISHING ===================
const FISH = [[3578, 'a fish', 1, 46], [3581, 'a shrimp', 1, 14], [3580, 'a northern pike', 2, 14], [7159, 'a green perch', 3, 9], [7158, 'a rainbow trout', 3, 9], [3579, 'a salmon', 4, 6], [901, 'a marlin', 10, 2]];
export const fishing = {
  id: 'fishing', name: 'Fishing', aliases: ['angeln', 'fish'], actions: {}, help: 'Fishing: right-click the pond water, when it bubbles right-click again fast. Lever = 2-minute contest',
  setup(host) {
    const L = host.layout.fishing; this.area = L.area; this.spawn = L.spawn; this.casts = new Map(); this.contest = null;
    this.water = new Set(L.water);
    lever(host, L.lever[0], L.lever[1], 'fishing', 'start', 'Start a 2-minute fishing contest');
    lever(host, L.lever[0] - 2, L.lever[1], 'fishing', 'duel', 'Fishing duel: first to 10 points wins');
    this.actions.start = (host, c) => this.startContest(host, c);
    this.actions.duel = (host, c) => this.startContest(host, c, 10);
    this.actions.reset = (host) => { this.endContest(host, true); };
  },
  isWater(host, x, y) { const t = host.world.tile(x, y); return !!(t && t[0] && this.water.has(t[0].id)); },
  onUse(host, c, it, x, y) {
    if (!inRect(this.area, x, y) || !this.isWater(host, x, y)) return false;
    if (Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) > 6) { host.msg(c.id, 'This is too far away.'); return true; }
    const cast = this.casts.get(c.id);
    if (cast && cast.phase === 'bite') { this.catch(host, c, cast); return true; }
    if (cast) { clearTimeout(cast.t1); clearTimeout(cast.t2); }
    const k = { x, y, phase: 'wait' }; this.casts.set(c.id, k); host.effect(x, y, 2);
    k.t1 = host.later(1800 + Math.random() * 5000, () => {
      if (this.casts.get(c.id) !== k) return; const p = host.world.creatures.get(c.id); if (!p || !near(p, [x, y], 7)) { this.casts.delete(c.id); return; }
      k.phase = 'bite'; host.effect(x, y, 26); host.effect(x, y, 2); host.msg(c.id, 'Something bites! Right-click the water NOW!', 'orange');
      k.t2 = host.later(1300, () => { if (this.casts.get(c.id) === k) { this.casts.delete(c.id); host.msg(c.id, 'It got away…'); } });
    });
    return true;
  },
  catch(host, c, k) {
    clearTimeout(k.t2); this.casts.delete(c.id);
    let r = Math.random() * FISH.reduce((a, f) => a + f[3], 0); let f = FISH[0]; for (const x of FISH) { r -= x[3]; if (r <= 0) { f = x; break; } }
    host.giveItem(c.id, f[0], 1); host.effect(k.x, k.y, 2); host.sayAt(c.x, c.y, c.name + ' caught ' + f[1] + '!' + (f[2] >= 4 ? ' Wow!' : ''), f[2] >= 4 ? 'red' : 'orange');
    if (this.contest && Date.now() < this.contest.end) {
      const s = this.contest.scores; s[c.name] = (s[c.name] || 0) + f[2];
      if (this.contest.target) { host.msgAll('Fishing duel: ' + Object.entries(s).map(([n, p]) => n + ' ' + p).join(' · ') + ' (first to ' + this.contest.target + ')', 'orange'); if (s[c.name] >= this.contest.target) { host.later(300, () => this.endContest(host)); } }
      else host.msg(c.id, '+' + f[2] + ' points (' + s[c.name] + ' total)', 'green');
    }
  },
  startContest(host, c, target) {
    if (this.contest) { host.msg(c.id, 'A contest is already running.'); return; }
    const ms = target ? 600000 : 120000; this.contest = { end: Date.now() + ms, scores: {}, target };
    host.msgAll((target ? 'Fishing DUEL started by ' + c.name + ' – the first to ' + target + ' points wins!' : 'Fishing contest started by ' + c.name + '! 2 minutes') + ' (fish 1, pike 2, perch/trout 3, salmon 4, marlin 10 points)', 'green');
    this.cTimer = host.later(ms, () => this.endContest(host));
  },
  endContest(host, silent) {
    if (!this.contest) return; clearTimeout(this.cTimer); this._lastTarget = this.contest.target; const s = Object.entries(this.contest.scores).sort((a, b) => b[1] - a[1]); this.contest = null;
    if (silent) return;
    host.msgAll(s.length ? 'Fishing ' + (this._lastTarget ? 'duel' : 'contest') + ' over: ' + s.map(([n, p]) => n + ' ' + p).join(', ') + ' – ' + s[0][0] + ' wins!' : 'Fishing contest over – nobody caught anything.', 'green');
    const w = s.length && players(host).find(p => p.name === s[0][0]); if (w) host.effect(w.x, w.y, 30);
  },
  onLeave(host, pid) { const k = this.casts.get(pid); if (k) { clearTimeout(k.t1); clearTimeout(k.t2); this.casts.delete(pid); } },
};

// =================== MAZE ===================
export const maze = {
  id: 'maze', name: 'Maze race', aliases: ['labyrinth', 'labyrinth', 'irrgarten'], actions: {}, help: 'Maze: pull the lever at the entrance – first one at the treasure chest wins. Every round has a new maze',
  setup(host) {
    const L = host.layout.maze; this.L = L; this.area = L.area; this.spawn = L.spawn; this.goal = L.goal; this.start = L.start; this.run = null;
    lever(host, L.lever[0], L.lever[1], 'maze', 'start', 'Start a maze race (new maze)');
    this.actions.start = (host, c) => this.startRace(host, c);
    this.actions.reset = (host) => { this.build(host, false); this.run = null; };
    this.build(host, true);
  },
  generate() {
    const [x0, y0, x1, y1] = this.area; const W = x1 - x0 + 1, H = y1 - y0 + 1; const cw = (W - 1) / 2, ch = (H - 1) / 2;
    const wall = Array.from({ length: H }, () => Array(W).fill(true)); const seen = Array.from({ length: ch }, () => Array(cw).fill(false));
    const stack = [[cw - 1, ch - 1]]; seen[ch - 1][cw - 1] = true; wall[(ch - 1) * 2 + 1][(cw - 1) * 2 + 1] = false;
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1]; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy, dx, dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && !seen[y][x]);
      if (!nb.length) { stack.pop(); continue; }
      const [nx, ny, dx, dy] = nb[Math.floor(Math.random() * nb.length)]; seen[ny][nx] = true;
      wall[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = false; wall[ny * 2 + 1][nx * 2 + 1] = false; stack.push([nx, ny]);
    }
    // a few extra openings → more than one way
    for (let k = 0; k < Math.round(cw * ch * 0.06); k++) { const x = 1 + Math.floor(Math.random() * (W - 2)), y = 1 + Math.floor(Math.random() * (H - 2)); if ((x % 2) !== (y % 2) && wall[y][x]) wall[y][x] = false; }
    const sy = this.start[1] - y0; wall[sy][W - 1] = false; // entrance
    return wall;
  },
  build(host, direct) {
    const [x0, y0] = this.area; const wall = this.generate(); const H = wall.length, W = wall[0].length; const G = this.L.walls;
    const isW = (x, y) => y >= 0 && y < H && x >= 0 && x < W && wall[y][x];
    const ops = [];
    if (!direct) for (const { x, y, item } of host.world.itemsWhere(i => i.tag && i.tag.zone === 'maze')) ops.push({ t: 'rm', x, y, u: item.u });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!wall[y][x]) continue;
      const E = isW(x + 1, y), S = isW(x, y + 1), N = isW(x, y - 1), Wn = isW(x - 1, y);
      const kind = E && S ? 'c' : E ? 'h' : S ? 'v' : (Wn && N) ? 'p' : Wn ? 'h' : N ? 'v' : 'p';
      const ids = G[kind]; const id = ids[Math.floor(Math.random() * ids.length)];
      if (direct) put(host.world, x0 + x, y0 + y, id, { tag: { zone: 'maze' }, fix: 1 });
      else ops.push({ t: 'add', x: x0 + x, y: y0 + y, item: { u: host.newUid(), id, tag: { zone: 'maze' }, fix: 1 } });
    }
    if (!direct) {
      // never trap a player inside a wall
      for (const p of players(host)) if (inRect(this.area, p.x, p.y)) host.teleport(p.id, this.spawn[0], this.spawn[1]);
      host.emitBatch(ops);
    }
  },
  startRace(host, c) {
    if (this.run && Date.now() - this.run.t0 < 240000 && this.run.left.size) { host.msg(c.id, 'A maze race is running.'); return; }
    const ids = players(host).filter(p => near(p, this.spawn, 6) || inRect(this.area, p.x, p.y)).map(p => p.id); if (!ids.length) ids.push(c.id);
    this.build(host, false);
    ids.forEach((id, i) => host.teleport(id, this.start[0], this.start[1] - 1 + (i % 3)));
    this.run = { ids: new Set(ids), left: new Set(ids), t0: Date.now() + 3000, done: [] };
    host.msgAll('Maze race: ' + ids.map(id => (host.world.creatures.get(id) || {}).name).join(', ') + ' – find the treasure chest!', 'green');
    countdown(host, ids, this.start[0], this.start[1], () => { if (this.run) this.run.t0 = Date.now(); });
  },
  onStep(host, c, x, y) {
    const r = this.run; if (!r || !r.left.has(c.id)) return;
    if (Math.abs(x - this.goal[0]) <= 0 && Math.abs(y - this.goal[1]) <= 0 || (Math.abs(x - this.goal[0]) + Math.abs(y - this.goal[1]) === 1)) {
      r.left.delete(c.id); const t = Date.now() - r.t0; r.done.push([c.name, t]); host.effect(x, y, 30);
      host.msgAll('Maze: ' + c.name + ' reached the treasure in ' + fmt(t) + (r.done.length === 1 ? ' – WINNER!' : ' (place ' + r.done.length + ')'), 'green');
      host.later(1500, () => host.teleport(c.id, this.spawn[0], this.spawn[1]));
      if (!r.left.size) { host.msgAll('Maze race over: ' + r.done.map(([n, t], i) => (i + 1) + '. ' + n + ' ' + fmt(t)).join(', '), 'green'); this.run = null; }
    }
  },
  onLeave(host, pid) { if (this.run) { this.run.left.delete(pid); this.run.ids.delete(pid); } },
};

// =================== RACE TRACK ===================
export const race = {
  id: 'race', name: 'Race track', aliases: ['rennen', 'wettrennen', 'racing'], actions: {}, help: 'Race: 2 laps around the track. Mud slows down, energy fields boost',
  setup(host) {
    const L = host.layout.race; this.L = L; this.spawn = L.spawn; this.run = null; this.mud = new Set(L.mud.map(p => p + '')); this.boost = new Set(L.boost.map(p => p + ''));
    const [ox0, oy0, ox1, oy1] = L.track, [ix0, iy0, ix1, iy1] = L.inner;
    this.onTrack = (x, y) => x >= ox0 && x <= ox1 && y >= oy0 && y <= oy1 && !(x >= ix0 && x <= ix1 && y >= iy0 && y <= iy1) && (Math.min(x - ox0, ox1 - x) + Math.min(y - oy0, oy1 - y)) >= 2;
    this.area = L.track;
    lever(host, L.lever[0], L.lever[1], 'race', 'start', 'Start a race (2 laps)');
    this.actions.start = (host, c) => this.startRace(host, c);
    this.actions.reset = (host) => this.stop(host);
  },
  section(x, y) { const [ix0, iy0, ix1, iy1] = this.L.inner; if (x < ix0) return 'W'; if (y < iy0) return 'N'; if (x > ix1) return 'E'; return 'S'; },
  startRace(host, c) {
    if (this.run) { host.msg(c.id, 'A race is running.'); return; }
    const ids = players(host).filter(p => near(p, this.spawn, 6) || this.onTrack(p.x, p.y)).map(p => p.id).slice(0, 9); if (!ids.length) ids.push(c.id);
    const [gx, gy] = this.L.grid; const lane = this.L.track[3] - this.L.inner[3];
    ids.forEach((id, i) => { const x = gx + 1 + Math.floor(i / lane) * 2, y = this.L.inner[3] + 1 + (i % lane); const cc = host.world.creatures.get(id); host.effect(cc.x, cc.y, 3); host.emit({ t: 'pos', id, x, y, dir: 3 }); host.effect(x, y, 11); });
    const st = {}; for (const id of ids) st[id] = { lap: 0, seen: new Set(), last: 'S' };
    this.run = { ids, st, t0: Date.now() + 3000, done: [], going: false };
    host.msgAll('Race: ' + ids.map(id => host.world.creatures.get(id).name).join(', ') + ' – 2 laps, run west (left) first!', 'green');
    countdown(host, ids, gx, gy, () => { if (this.run) { this.run.t0 = Date.now(); this.run.going = true; this.run.timer = host.later(300000, () => this.stop(host, 'Time is up!')); } });
  },
  stop(host, why) {
    const r = this.run; if (!r) return; clearTimeout(r.timer); this.run = null;
    for (const id of r.ids) if (host.world.creatures.get(id)) host.setFlag(id, 'spd', null);
    host.msgAll((why ? why + ' ' : '') + 'Race over: ' + (r.done.length ? r.done.map(([n, t], i) => (i + 1) + '. ' + n + ' ' + fmt(t)).join(', ') : 'nobody finished.'), 'green');
  },
  speed(host, c, x, y) {
    let s = 1; if (c._boost && Date.now() < c._boost) s = 0.55; if (this.mud.has(x + ',' + y)) s *= 1.9;
    if (!this.onTrack(x, y)) s = null; // back in the overworld
    if ((c.spd || null) !== s) host.setFlag(c.id, 'spd', s); // always set while racing -> race speed does not depend on the overworld speed
  },
  onStep(host, c, x, y) {
    if (!this.onTrack(x, y) && !c.spd) return;
    if (this.boost.has(x + ',' + y)) { c._boost = Date.now() + 3000; host.effect(x, y, 12); host.later(3050, () => { const p = host.world.creatures.get(c.id); if (p) this.speed(host, p, p.x, p.y); }); }
    this.speed(host, c, x, y);
    const r = this.run; if (!r || !r.going) return; const s = r.st[c.id]; if (!s || s.fin) return;
    const sec = this.section(x, y); s.seen.add(sec);
    const [lx] = this.L.line;
    if (sec === 'S' && x === lx && s.seen.has('W') && s.seen.has('N') && s.seen.has('E')) {
      s.lap++; s.seen = new Set(['S']);
      if (s.lap >= 2) {
        s.fin = true; const t = Date.now() - r.t0; r.done.push([c.name, t]); host.effect(x, y, 30); host.setFlag(c.id, 'spd', null);
        host.msgAll('Race: ' + c.name + ' finishes in ' + fmt(t) + (r.done.length === 1 ? ' – WINNER!' : ' (place ' + r.done.length + ')'), 'green');
        if (r.ids.every(id => !r.st[id] || r.st[id].fin || !host.world.creatures.get(id))) this.stop(host);
      } else { host.sayAt(x, y, c.name + ': last lap!', 'orange'); host.effect(x, y, 14); }
    }
  },
  onLeave(host, pid) { const r = this.run; if (r && r.st[pid]) { delete r.st[pid]; r.ids = r.ids.filter(i => i !== pid); if (!r.ids.length) this.stop(host); } },
};

// =================== SNAKE / TRON ===================
const TICK = 230;
export const snake = {
  id: 'snake', name: 'Snake / Tron', aliases: ['tron', 'lightcycle'], actions: {}, help: 'Snake: you move by yourself, steer with arrow keys/WASD. Tron mode = endless trail, Snake mode = eat apples to grow',
  setup(host) {
    const L = host.layout.snake; this.L = L; this.area = L.area; this.spawn = L.spawn; this.run = null; host.world.settings.snakeMode = host.world.settings.snakeMode || 'tron';
    lever(host, L.lever[0], L.lever[1], 'snake', 'start', 'Start a Snake round');
    lever(host, L.lever2[0], L.lever2[1], 'snake', 'mode', 'Switch mode: Tron / Snake');
    this.actions.start = (host, c) => this.startRound(host, c);
    this.actions.mode = (host, c) => { if (this.run) { host.msg(c.id, 'Wait until the round is over.'); return; } const m = host.world.settings.snakeMode === 'tron' ? 'snake' : 'tron'; host.emit({ t: 'setting', k: 'snakeMode', v: m }); host.msgAll('Snake arena mode: ' + (m === 'tron' ? 'TRON (endless light trails)' : 'SNAKE (eat apples to grow longer)'), 'green'); };
    this.actions.reset = (host) => this.end(host, true);
  },
  startRound(host, c) {
    if (this.run) { host.msg(c.id, 'A round is running.'); return; }
    const [x0, y0, x1, y1] = this.area;
    const ids = players(host).filter(p => near(p, this.spawn, 6) || inRect(this.area, p.x, p.y)).map(p => p.id).slice(0, 8); if (!ids.length) ids.push(c.id);
    this.clear(host);
    const mid = Math.floor((y0 + y1) / 2); const slots = [[x0 + 2, mid, 1], [x1 - 2, mid, 3], [x0 + 2, y0 + 2, 1], [x1 - 2, y1 - 2, 3], [x0 + 2, y1 - 2, 1], [x1 - 2, y0 + 2, 3], [Math.floor((x0 + x1) / 2), y0 + 1, 2], [Math.floor((x0 + x1) / 2), y1 - 1, 0]];
    const mode = host.world.settings.snakeMode || 'tron';
    const st = {}; ids.forEach((id, i) => { const [x, y, d] = slots[i]; const cc = host.world.creatures.get(id); host.effect(cc.x, cc.y, 3); host.emit({ t: 'pos', id, x, y, dir: d }); host.effect(x, y, 11); st[id] = { dir: d, next: d, alive: true, col: i, tail: [], len: 3, score: 0 }; });
    this.run = { ids, st, mode, t0: 0, tick: null, apples: new Map() };
    if (mode === 'snake') for (let i = 0; i < Math.max(3, ids.length + 1); i++) this.apple(host);
    host.msgAll((mode === 'tron' ? 'TRON' : 'SNAKE') + ' round: ' + ids.map(id => host.world.creatures.get(id).name).join(', ') + '! Steer with the arrow keys/WASD.', 'green');
    countdown(host, ids, Math.floor((x0 + x1) / 2), mid, () => { if (!this.run) return; for (const id of ids) host.setFlag(id, 'auto', true); this.run.t0 = Date.now(); this.run.tick = setInterval(() => { try { this.step(host); } catch (e) { console.error(e); } }, TICK); });
  },
  apple(host) {
    const [x0, y0, x1, y1] = this.area;
    for (let k = 0; k < 50; k++) { const x = x0 + Math.floor(Math.random() * (x1 - x0 + 1)), y = y0 + Math.floor(Math.random() * (y1 - y0 + 1)); if (this.blocked(host, x, y) || host.world.creatureAt(x, y)) continue; const it = host.addItem(x, y, 3585, { tag: { zone: 'snake', apple: true }, fix: 1 }); this.run.apples.set(x + ',' + y, it.u); return; }
  },
  blocked(host, x, y) { if (!inRect(this.area, x, y)) return true; const t = host.world.tile(x, y); return !!(t && t.some(i => i.tag && i.tag.trail)); },
  onSteer(host, c, d) { const r = this.run; const s = r && r.st[c.id]; if (!s || !s.alive) return false; if ((d + 2) % 4 === s.dir) return true; s.next = d; host.emit({ t: 'turn', id: c.id, dir: d }); return true; },
  step(host) {
    const r = this.run; if (!r) return; const moves = [];
    for (const id of r.ids) {
      const s = r.st[id]; const c = host.world.creatures.get(id); if (!s.alive || !c) continue;
      s.dir = s.next; const nx = c.x + DXY[s.dir][0], ny = c.y + DXY[s.dir][1]; moves.push({ id, c, s, nx, ny });
    }
    const target = new Map(); for (const m of moves) { const k = m.nx + ',' + m.ny; target.set(k, (target.get(k) || 0) + 1); }
    const ops = []; const dead = [];
    for (const m of moves) {
      const k = m.nx + ',' + m.ny; const other = host.world.creatureAt(m.nx, m.ny, m.id);
      if (this.blocked(host, m.nx, m.ny) || target.get(k) > 1 || (other && (!r.st[other.id] || !r.st[other.id].alive || moves.every(o => o.id !== other.id)))) { dead.push(m); continue; }
      if (other) { const om = moves.find(o => o.id === other.id); if (om && om.nx === m.c.x && om.ny === m.c.y) { dead.push(m); continue; } }
      const it = { u: host.newUid(), id: CUSTOM.trail0 + (m.s.col % TRAIL_COLORS.length), tag: { zone: 'snake', trail: true }, fix: 1 };
      ops.push({ t: 'add', x: m.c.x, y: m.c.y, item: it }); m.s.tail.push([m.c.x, m.c.y, it.u]);
      ops.push({ t: 'step', id: m.id, x: m.nx, y: m.ny, dir: m.s.dir, dur: TICK });
      const au = r.apples.get(k); if (au) { r.apples.delete(k); const f = host.world.findItem(au); if (f) ops.push({ t: 'rm', x: f.x, y: f.y, u: au }); m.s.len += 2; m.s.score++; host.later(10, () => { if (this.run) this.apple(host); }); }
      if (r.mode === 'snake') while (m.s.tail.length > m.s.len) { const [tx, ty, tu] = m.s.tail.shift(); ops.push({ t: 'rm', x: tx, y: ty, u: tu }); }
    }
    host.emitBatch(ops);
    for (const m of dead) this.crash(host, m.id, m.c);
    const alive = r.ids.filter(id => r.st[id].alive && host.world.creatures.get(id));
    if ((r.ids.length > 1 && alive.length <= 1) || alive.length === 0) {
      const w = alive.length === 1 ? host.world.creatures.get(alive[0]) : null; const secs = ((Date.now() - r.t0) / 1000).toFixed(1);
      if (r.ids.length > 1) host.msgAll(w ? w.name + ' wins the ' + (r.mode === 'tron' ? 'Tron' : 'Snake') + ' round!' : 'Nobody survived!', 'green');
      else host.msgAll('Snake: you survived ' + secs + ' s' + (r.mode === 'snake' ? ' and ate ' + r.st[r.ids[0]].score + ' apples' : '') + '.', 'green');
      if (w) host.effect(w.x, w.y, 30);
      this.end(host);
    }
  },
  crash(host, id, c) {
    const r = this.run; const s = r.st[id]; s.alive = false; host.effect(c.x, c.y, 7); host.sayAt(c.x, c.y, c.name + ' crashed!', 'red');
    host.setFlag(id, 'auto', null);
    if (r.mode === 'snake') host.emitBatch(s.tail.map(([x, y, u]) => ({ t: 'rm', x, y, u }))); s.tail = [];
    if (r.ids.length > 1) host.later(400, () => host.teleport(id, this.spawn[0], this.spawn[1]));
  },
  end(host, silent) {
    const r = this.run; if (!r) { this.clear(host); return; } clearInterval(r.tick); this.run = null;
    for (const id of r.ids) if (host.world.creatures.get(id)) { host.setFlag(id, 'auto', null); host.setFlag(id, 'frozen', null); }
    host.later(1500, () => { if (!this.run) { this.clear(host); for (const id of r.ids) { const c = host.world.creatures.get(id); if (c && inRect(this.area, c.x, c.y)) host.teleport(id, this.spawn[0], this.spawn[1]); } } });
  },
  clear(host) { host.emitBatch(host.world.itemsWhere(i => i.tag && i.tag.zone === 'snake').map(({ x, y, item }) => ({ t: 'rm', x, y, u: item.u }))); },
  onLeave(host, pid) { const r = this.run; if (r && r.st[pid]) { r.st[pid].alive = false; } },
};

export default [fishing, maze, race, snake];
