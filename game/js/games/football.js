// Football on the big pitch: walk into the ball = short kick (optional), right-click the ball = long shot. Goals are counted.
import { DXY } from '../world.js';
import { lever, inRect, put } from './common.js';
import { CUSTOM } from '../custom.js';

const game = {
  id: 'fussball', name: 'Football', aliases: ['fußball', 'football', 'soccer'], score: { n: 0, s: 0 }, ballUid: null, moving: false, actions: {},
  help: 'Football: right-click the ball = long shot (5 fields) in the direction you stand from it. Walking into the ball = short kick (can be switched off with the lever next to the entrance).',
  setup(host) {
    const L = host.layout.fussball; this.L = L; const F = this.F = L.field; this.area = [F[0], F[1] - 1, F[2], F[3] + 1]; this.spawn = L.spawn; this.score = { n: 0, s: 0 }; this.moving = false;
    this.goalN = L.goalN; this.goalS = L.goalS; this.start = L.ball;
    const w = host.world, ids = host.games._ids;
    if (w.settings.fbAutoKick === undefined) w.settings.fbAutoKick = true;
    // chalk lines
    const midY = Math.floor((F[1] + F[3]) / 2), bx0 = F[0] + 5, bx1 = F[2] - 5;
    for (let y = F[1]; y <= F[3]; y++) for (let x = F[0]; x <= F[2]; x++) {
      let m = 0; if (y === F[1]) m |= 1; if (y === F[3]) m |= 4; if (x === F[0]) m |= 8; if (x === F[2]) m |= 2; if (y === midY) m |= 16;
      for (const [top, dir] of [[F[1], 1], [F[3], -1]]) { const d = (y - top) * dir; if (d >= 0 && d <= 4 && x >= bx0 && x <= bx1) { if (d === 4) m |= dir > 0 ? 4 : 1; if (x === bx0) m |= 8; if (x === bx1) m |= 2; } }
      const cx = this.start[0], cy = midY;
      if (Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1) { put(w, x, y, CUSTOM.circle0 + (y - cy + 1) * 3 + (x - cx + 1), { fix: 1 }); m &= ~16; }
      if (m) put(w, x, y, CUSTOM.line0 + m, { fix: 1 });
    }
    put(w, this.start[0], midY, CUSTOM.spot, { fix: 1 });
    this.goalN.forEach(([x, y], i) => put(w, x, y, CUSTOM.goalN0 + (i === 0 ? 0 : i === this.goalN.length - 1 ? 2 : 1), { fix: 1, block: 1 }));
    this.goalS.forEach(([x, y], i) => put(w, x, y, CUSTOM.goalS0 + (i === 0 ? 0 : i === this.goalS.length - 1 ? 2 : 1), { fix: 1, block: 1 }));
    for (const b of w.itemsWhere(i => i.id === ids.football)) { const t = w.tile(b.x, b.y); t.splice(t.indexOf(b.item), 1); }
    const ball = put(w, this.start[0], this.start[1], ids.football, { tag: { zone: 'fussball', ball: true } }); this.ballUid = ball.u;
    lever(host, L.lever[0], L.lever[1], 'fussball', 'reset', 'Reset football (ball to the centre, score 0:0)');
    lever(host, L.lever2[0], L.lever2[1], 'fussball', 'autokick', 'Switch: kick by walking into the ball on/off');
    this.actions.reset = (host) => { this.score = { n: 0, s: 0 }; this.resetBall(host); host.msgAll('Football: new match, 0:0', 'green'); };
    this.actions.autokick = (host, c) => { const v = !host.world.settings.fbAutoKick; host.emit({ t: 'setting', k: 'fbAutoKick', v }); host.msgAll('Football: kicking by walking into the ball is now ' + (v ? 'ON' : 'OFF (only right-click kicks)') + '.', 'green'); };
  },
  saveState() { return { score: this.score }; },
  loadState(host, st) { this.score = st.score || { n: 0, s: 0 }; const b = host.world.itemsWhere(i => i.tag && i.tag.ball)[0]; if (b) this.ballUid = b.item.u; },
  resetBall(host) { this.moving = false; if (!host.world.findItem(this.ballUid)) { const it = host.addItem(this.start[0], this.start[1], host.games._ids.football, { tag: { zone: 'fussball', ball: true } }); this.ballUid = it.u; } else host.moveItem(this.ballUid, ...this.start); host.effect(...this.start, 11); },
  isGoal(x, y) { return this.goalN.some(([a, b]) => a === x && b === y) ? 'n' : this.goalS.some(([a, b]) => a === x && b === y) ? 's' : null; },
  ballFree(host, x, y) { if (this.isGoal(x, y)) return true; if (!inRect(this.F, x, y)) return false; return host.world.walkable(x, y); },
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
      host.later(85, fly);
    };
    fly();
  },
  ballAt(host, x, y) { const t = host.world.tile(x, y); return !!(t && t.some(i => i.u === this.ballUid)); },
  canStep(host, c, x, y) { return host.world.settings.fbAutoKick || !this.ballAt(host, x, y); },
  onBump(host, c, nx, ny, d) {
    if (!host.world.settings.fbAutoKick || !this.ballAt(host, nx, ny)) return false;
    this.kick(host, c, d, 1 + Math.floor(Math.random() * 2)); return true;
  },
  onStep(host, c, x, y) { if (host.world.settings.fbAutoKick && this.ballAt(host, x, y)) this.kick(host, c, c.dir, 1); },
  onUse(host, c, it) { if (it.u !== this.ballUid) return false; const f = host.world.findItem(it.u); const dx = Math.sign(f.x - c.x), dy = Math.sign(f.y - c.y); const d = DXY.findIndex(v => v[0] === dx && v[1] === dy); if (d >= 0) this.kick(host, c, d, 5); else host.msg(c.id, 'Stand next to the ball to shoot.'); return true; },
};
export default game;
