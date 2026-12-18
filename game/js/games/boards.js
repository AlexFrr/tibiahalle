// Brettspiele: Schach, Mühle, Reversi, Tic-Tac-Toe, Vier gewinnt
import { put, tagZone, lever, stdReset, inRect, clearMovables } from './common.js';
import { CUSTOM } from '../custom.js';

function pile(host, x, y, id, n, zone) { clearMovables(host.world, x, y); return put(host.world, x, y, id, { n, tag: { zone } }); }

function board(def) {
  const g = { ...def, actions: {} };
  g.setup = function (host) {
    def.setupExtra && def.setupExtra.call(g, host);
    tagZone(host.world, g.id, g.area);
    lever(host, g.lever[0], g.lever[1], g.id, 'reset', g.name + ' zurücksetzen');
    g.actions.reset = stdReset(g);
  };
  return g;
}

export const chess = board({ id: 'schach', name: 'Schach', aliases: ['chess'], area: [33094, 32841, 33101, 32848], spawn: [33098, 32850], lever: [33102, 32849] });

export const muehle = board({
  id: 'muehle', name: 'Mühle', aliases: ['mühle', 'mill'], area: [33104, 32843, 33110, 32849], spawn: [33107, 32851], lever: [33111, 32850],
  setupExtra(host) { const ids = host.games._ids; pile(host, 33103, 32846, CUSTOM.mill_white, 9, 'muehle'); pile(host, 33111, 32846, CUSTOM.mill_black, 9, 'muehle'); },
});

export const reversi = board({
  id: 'reversi', name: 'Reversi', aliases: ['othello'], area: [33116, 32842, 33123, 32849], spawn: [33125, 32846], lever: [33125, 32849],
  setupExtra(host) {
    const ids = host.games._ids; const w = host.world;
    // Steine rechts neben dem Brett (aus der Map) aufräumen und Vorrat anlegen
    for (let y = 32840; y <= 32850; y++) for (let x = 33124; x <= 33126; x++) { const t = w.tile(x, y); if (t) for (let i = t.length - 1; i >= 0; i--) if (t[i].id === ids.reversi_a || t[i].id === ids.reversi_b) t.splice(i, 1); }
    for (let i = 0; i < 30; i++) put(w, 33124, 32843, ids.reversi_a, { tag: { zone: 'reversi' } });
    for (let i = 0; i < 30; i++) put(w, 33124, 32847, ids.reversi_b, { tag: { zone: 'reversi' } });
  },
});
reversi.onUse = function (host, c, it, x, y) { // Rechtsklick = Stein umdrehen
  const ids = host.games._ids; if (it.id !== ids.reversi_a && it.id !== ids.reversi_b) return false;
  if (!inRect(this.area, x, y)) return false;
  host.transform(it.u, it.id === ids.reversi_a ? ids.reversi_b : ids.reversi_a); return true;
};

export const ttt = board({
  id: 'ttt', name: 'Tic-Tac-Toe', aliases: ['tictactoe', 'tic'], area: [33105, 32866, 33111, 32868], spawn: [33108, 32864], lever: [33113, 32867],
  setupExtra(host) { const ids = host.games._ids; for (const x of [33104, 33112]) { pile(host, x, 32866, CUSTOM.ttt_x, 5, 'ttt'); pile(host, x, 32868, CUSTOM.ttt_o, 5, 'ttt'); } },
});

export const c4 = board({
  id: '4gewinnt', name: 'Vier gewinnt', aliases: ['vier', 'viergewinnt', 'c4'], area: [33105, 32857, 33111, 32863], spawn: [33108, 32864], lever: [33113, 32860],
  setupExtra(host) { const ids = host.games._ids; pile(host, 33104, 32858, CUSTOM.c4_red, 21, '4gewinnt'); pile(host, 33112, 32858, CUSTOM.c4_yellow, 21, '4gewinnt'); },
});
// Schwerkraft: Stein fällt in die unterste freie Zeile der Spalte
c4.onMove = function (host, c, it, m) {
  if (!inRect(this.area, m.x, m.y) || inRect(this.area, m.fx, m.fy)) return true;
  const isPiece = id => id === CUSTOM.c4_red || id === CUSTOM.c4_yellow;
  if (it.n > 1 && (parseInt(m.count) || 1) > 1) m.count = 1; // immer nur ein Stein
  if (!isPiece(it.id)) return true;
  let y = this.area[3]; while (y >= this.area[1]) { const t = host.world.tile(m.x, y); if (!t || !t.some(i => isPiece(i.id))) break; y--; }
  if (y < this.area[1]) { host.msg(c.id, 'Diese Spalte ist voll.', 'white'); return false; }
  m.y = y; return true;
};

export default [chess, muehle, reversi, ttt, c4];
