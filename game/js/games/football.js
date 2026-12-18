// Football: walk into the ball to kick it, goals are counted
import { DXY } from '../world.js';
import { lever, inRect, shiftPt, shiftRect } from './common.js';

const SRC = { BALL: [33089, 32825], GOAL_N: [[33088, 32817], [33089, 32817], [33090, 32817]], GOAL_S: [[33088, 32833], [33089, 32833], [33090, 32833]], FIELD: [33085, 32817, 33093, 32833], LEVER: [33083, 32818], SPAWN: [33089, 32829] };
let BALL_START, GOAL_N, GOAL_S, FIELD;

const game = {
  id: 'fussball', name: 'Football', aliases: ['fußball', 'football', 'soccer'], area: SRC.FIELD, spawn: SRC.SPAWN,
  score: { n: 0, s: 0 }, ballUid: null, moving: false, actions: {}, help: 'Football: walk into the ball = short pass (1-2 fields), right-click the ball = long shot (4 fields)',
  setup(host) {
    const d = (host.layout.fussball || {}).d || [0, 0];
    BALL_START = shiftPt(SRC.BALL, d); FIELD = shiftRect(SRC.FIELD, d); GOAL_N = SRC.GOAL_N.map(p => shiftPt(p, d)); GOAL_S = SRC.GOAL_S.map(p => shiftPt(p, d));
    this.area = FIELD; this.spawn = shiftPt(SRC.SPAWN, d); this.score = { n: 0, s: 0 }; this.moving = false;
    const w = host.world, ids = host.games._ids;
    for (const b of w.itemsWhere(i => i.id === ids.football)) { const t = w.tile(b.x, b.y); t.splice(t.indexOf(b.item), 1); }
    let t = w.tile(...BALL_START); if (!t) { t = []; w.tiles.set(BALL_START.join(','), t); }
    const ball = { u: w.nextUid++, id: ids.football, tag: { zone: 'fussball', ball: true } }; t.push(ball); this.ballUid = ball.u;
    // Goal force fields: decoration only
    for (const g of [...GOAL_N, ...GOAL_S]) { const gt = w.tile(...g); if (gt) for (const i of gt) i.fix = 1; }
    lever(host, ...shiftPt(SRC.LEVER, d), 'fussball', 'reset', 'Reset football (ball to center, score 0:0)');
    this.actions.reset = (host, c) => { this.score = { n: 0, s: 0 }; this.resetBall(host); host.msgAll('Football: new match, 0:0', 'green'); };
  },
  saveState() { return { score: this.score }; },
  loadState(host, st) { this.score = st.score || { n: 0, s: 0 }; const b = host.world.itemsWhere(i => i.tag && i.tag.ball)[0]; if (b) this.ballUid = b.item.u; },
  resetBall(host) { this.moving = false; if (!host.world.findItem(this.ballUid)) { const ids = host.games._ids; const it = host.addItem(BALL_START[0], BALL_START[1], ids.football, { tag: { zone: 'fussball', ball: true } }); this.ballUid = it.u; } else host.moveItem(this.ballUid, ...BALL_START); host.effect(...BALL_START, 11); },
  isGoal(x, y) { return GOAL_N.some(([a, b]) => a === x && b === y) ? 'n' : GOAL_S.some(([a, b]) => a === x && b === y) ? 's' : null; },
  ballFree(host, x, y) { if (this.isGoal(x, y)) return true; if (!inRect(FIELD, x, y)) return false; return host.world.walkable(x, y); },
  kick(host, c, d, power) {
    if (this.moving) return; const f = host.world.findItem(this.ballUid); if (!f) return;
    this.moving = true; let left = power; let x = f.x, y = f.y;
    const fly = () => {
      if (!host.world.findItem(this.ballUid)) { this.moving = false; return; }
      const nx = x + DXY[d][0], ny = y + DXY[d][1];
      if (left <= 0 || !this.ballFree(host, nx, ny)) { this.moving = false; return; }
      x = nx; y = ny; left--; host.moveItem(this.ballUid, x, y);
      const goal = this.isGoal(x, y);
      if (goal) {
        if (goal === 'n') this.score.s++; else this.score.n++;
        host.effect(x, y, 30); host.sayAt(x, y, 'GOOOAL! ' + c.name + '  (North ' + this.score.n + ' : ' + this.score.s + ' South)', 'green');
        host.later(1500, () => this.resetBall(host)); return;
      }
      host.later(90, fly);
    };
    fly();
  },
  onBump(host, c, nx, ny, d) {
    const t = host.world.tile(nx, ny); if (!t || !t.some(i => i.u === this.ballUid)) return false;
    this.kick(host, c, d, 1 + Math.floor(Math.random() * 2)); return true;
  },
  onStep(host, c, x, y) { const t = host.world.tile(x, y); if (t && t.some(i => i.u === this.ballUid)) this.kick(host, c, c.dir, 1); },
  onUse(host, c, it) { if (it.u !== this.ballUid) return false; const f = host.world.findItem(it.u); const dx = Math.sign(f.x - c.x), dy = Math.sign(f.y - c.y); const d = DXY.findIndex(v => v[0] === dx && v[1] === dy); if (d >= 0) this.kick(host, c, d, 4); return true; },
};
export default game;
