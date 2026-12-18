// Fußball im Stadion: in den Ball laufen = schießen, Tore zählen
import { DXY } from '../world.js';
import { lever, tagZone, inRect } from './common.js';

const BALL_START = [33089, 32825];
const GOAL_N = [[33088, 32817], [33089, 32817], [33090, 32817]];
const GOAL_S = [[33088, 32833], [33089, 32833], [33090, 32833]];
const FIELD = [33085, 32817, 33093, 32833];

const game = {
  id: 'fussball', name: 'Fußball', aliases: ['fußball', 'football', 'soccer'], area: FIELD, spawn: [33089, 32829],
  score: { n: 0, s: 0 }, ballUid: null, moving: false, actions: {},
  setup(host) {
    const w = host.world, ids = host.games._ids;
    const b = w.itemsWhere(i => i.id === ids.football)[0];
    if (b) { const t = w.tile(b.x, b.y); t.splice(t.indexOf(b.item), 1); }
    const t = w.tile(...BALL_START); const ball = { u: w.nextUid++, id: ids.football, tag: { zone: 'fussball', ball: true } }; t.push(ball); this.ballUid = ball.u;
    lever(host, 33083, 32821, 'fussball', 'reset', 'Ball in die Mitte / Spielstand 0:0');
    this.actions.reset = (host, c) => { this.score = { n: 0, s: 0 }; this.resetBall(host); host.msgAll('Fußball: neues Spiel, 0:0', 'green'); };
  },
  resetBall(host) { this.moving = false; host.moveItem(this.ballUid, ...BALL_START); host.effect(...BALL_START, 11); },
  isGoal(x, y) { return GOAL_N.some(([a, b]) => a === x && b === y) ? 'n' : GOAL_S.some(([a, b]) => a === x && b === y) ? 's' : null; },
  ballFree(host, x, y) {
    if (this.isGoal(x, y)) return true;
    if (!inRect(FIELD, x, y)) return false;
    return host.world.walkable(x, y);
  },
  kick(host, c, d, power) {
    if (this.moving) return; const f = host.world.findItem(this.ballUid); if (!f) return;
    this.moving = true; let left = power; let x = f.x, y = f.y;
    const fly = () => {
      const nx = x + DXY[d][0], ny = y + DXY[d][1];
      if (left <= 0 || !this.ballFree(host, nx, ny)) { this.moving = false; return; }
      x = nx; y = ny; left--; host.moveItem(this.ballUid, x, y);
      const goal = this.isGoal(x, y);
      if (goal) {
        if (goal === 'n') this.score.s++; else this.score.n++;
        host.effect(x, y, 30); host.sayAt(x, y, 'TOOOR! ' + c.name + '  (Nord ' + this.score.n + ' : ' + this.score.s + ' Süd)', 'green');
        this.moving = false; host.later(1500, () => this.resetBall(host)); return;
      }
      host.later(90, fly);
    };
    fly();
  },
  onBump(host, c, nx, ny, d) {
    const t = host.world.tile(nx, ny); if (!t || !t.some(i => i.u === this.ballUid)) return false;
    this.kick(host, c, d, 3 + Math.floor(Math.random() * 3)); return true;
  },
  onStep(host, c, x, y) { // reinlaufen schiebt den Ball
    const t = host.world.tile(x, y); if (t && t.some(i => i.u === this.ballUid)) this.kick(host, c, c.dir, 2);
  },
  onUse(host, c, it) { if (it.u !== this.ballUid) return false; const f = host.world.findItem(it.u); const dx = Math.sign(f.x - c.x), dy = Math.sign(f.y - c.y); const d = DXY.findIndex(v => v[0] === dx && v[1] === dy); if (d >= 0) this.kick(host, c, d, 6); return true; },
};
export default game;
