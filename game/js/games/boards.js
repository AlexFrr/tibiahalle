// Board games: Chess, Mill, Reversi, Tic-Tac-Toe, Connect Four (coordinates from the old OT map, shifted via layout.json)
import { put, tagZone, lever, stdReset, inRect, clearMovables, shiftPt, shiftRect } from './common.js';
import { CUSTOM } from '../custom.js';

function pile(host, x, y, id, n, zone) { clearMovables(host.world, x, y); return put(host.world, x, y, id, { n, tag: { zone } }); }

function board(def) {
  const g = { ...def, actions: {} };
  g.setup = function (host) {
    const d = (host.layout[def.layoutKey || def.id] || {}).d || [0, 0];
    g.d = d; g.area = shiftRect(def.srcArea, d); g.spawn = shiftPt(def.srcSpawn, d);
    def.setupExtra && def.setupExtra.call(g, host, p => shiftPt(p, d));
    tagZone(host.world, g.id, g.area);
    lever(host, ...shiftPt(def.srcLever, d), g.id, 'reset', 'Reset ' + g.name);
    g.actions.reset = stdReset(g);
  };
  return g;
}

export const chess = board({ id: 'schach', name: 'Chess', aliases: ['chess'], srcArea: [33094, 32841, 33101, 32848], srcSpawn: [33098, 32850], srcLever: [33102, 32849] });

export const muehle = board({
  id: 'muehle', name: 'Mill', aliases: ['mühle', 'mill'], srcArea: [33104, 32843, 33110, 32849], srcSpawn: [33107, 32851], srcLever: [33111, 32850],
  setupExtra(host, S) { pile(host, ...S([33103, 32846]), CUSTOM.mill_white, 9, 'muehle'); pile(host, ...S([33111, 32846]), CUSTOM.mill_black, 9, 'muehle'); },
});

export const reversi = board({
  id: 'reversi', name: 'Reversi', aliases: ['othello'], srcArea: [33116, 32842, 33123, 32849], srcSpawn: [33120, 32851], srcLever: [33124, 32850],
  setupExtra(host, S) {
    const ids = host.games._ids; const w = host.world;
    for (const [x, y, id] of [[33119, 32845, ids.reversi_b], [33120, 32845, ids.reversi_a], [33119, 32846, ids.reversi_a], [33120, 32846, ids.reversi_b]]) put(w, ...S([x, y]), id, { tag: { zone: 'reversi' } });
    for (let i = 0; i < 30; i++) put(w, ...S([33124, 32843]), ids.reversi_a, { tag: { zone: 'reversi' } });
    for (let i = 0; i < 30; i++) put(w, ...S([33124, 32847]), ids.reversi_b, { tag: { zone: 'reversi' } });
  },
});
reversi.onUse = function (host, c, it, x, y) {
  const ids = host.games._ids; if (it.id !== ids.reversi_a && it.id !== ids.reversi_b) return false;
  if (!inRect(this.area, x, y)) return false;
  host.transform(it.u, it.id === ids.reversi_a ? ids.reversi_b : ids.reversi_a); host.effect(x, y, 13); return true;
};

export const ttt = board({
  id: 'ttt', name: 'Tic-Tac-Toe', aliases: ['tictactoe', 'tic'], layoutKey: 'ttt', srcArea: [33105, 32866, 33111, 32868], srcSpawn: [33108, 32865], srcLever: [33113, 32867],
  setupExtra(host, S) { for (const x of [33104, 33112]) { pile(host, ...S([x, 32866]), CUSTOM.ttt_x, 5, 'ttt'); pile(host, ...S([x, 32868]), CUSTOM.ttt_o, 5, 'ttt'); } },
});

export const c4 = board({
  id: '4gewinnt', name: 'Connect Four', aliases: ['vier', 'viergewinnt', 'c4', 'connect4'], layoutKey: 'c4', srcArea: [33105, 32857, 33111, 32863], srcSpawn: [33108, 32864], srcLever: [33113, 32860],
  setupExtra(host, S) { pile(host, ...S([33104, 32858]), CUSTOM.c4_red, 21, '4gewinnt'); pile(host, ...S([33112, 32858]), CUSTOM.c4_yellow, 21, '4gewinnt'); },
});
c4.onMove = function (host, c, it, m) {
  if (!inRect(this.area, m.x, m.y) || inRect(this.area, m.fx, m.fy)) return true;
  const isPiece = id => id === CUSTOM.c4_red || id === CUSTOM.c4_yellow;
  if (!isPiece(it.id)) return true;
  m.count = 1;
  let y = this.area[3]; while (y >= this.area[1]) { const t = host.world.tile(m.x, y); if (!t || !t.some(i => isPiece(i.id))) break; y--; }
  if (y < this.area[1]) { host.msg(c.id, 'This column is full.'); return false; }
  m.y = y; return true;
};

export default [chess, muehle, reversi, ttt, c4];
