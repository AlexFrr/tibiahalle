// Board games: Chess, Mill, Reversi, Tic-Tac-Toe, Connect Four (coordinates from the old OT map, shifted via layout.json)
import { put, tagZone, lever, stdReset, inRect, clearMovables, shiftPt, shiftRect, setupSkins, freeNear } from './common.js';
import { CUSTOM, chessId } from '../custom.js';

export const STONE_SETS = S => [{ id: 'stones', name: 'Stones', ids: { w: CUSTOM.mill_white, b: CUSTOM.mill_black } }, { id: 'pearls', name: 'Pearls', ids: { w: S(2143), b: S(2144) } }, { id: 'coins', name: 'Platinum & gold coins', ids: { w: S(2152), b: S(2148) } }, { id: 'gems', name: 'Sapphires & rubies', ids: { w: S(2146), b: S(2147) } }];
function pile(host, x, y, id, n, zone) { clearMovables(host.world, x, y); return put(host.world, x, y, id, { n, tag: { zone } }); }

function board(def) {
  const g = { ...def, actions: {} };
  g.setup = function (host) {
    const d = (host.layout[def.layoutKey || def.id] || {}).d || [0, 0];
    g.d = d; g.area = shiftRect(def.srcArea, d); g.spawn = shiftPt(def.srcSpawn, d);
    def.setupExtra && def.setupExtra.call(g, host, p => shiftPt(p, d));
    tagZone(host.world, g.id, g.area);
    const lv = shiftPt(def.srcLever, d);
    lever(host, ...lv, g.id, 'reset', 'Reset ' + g.name);
    g.actions.reset = stdReset(g);
    if (def.skins) {
      setupSkins(host, g, def.skins(host, S => host.extra.s2c[S]));
      const p = freeNear(host, lv[0], lv[1] + 1) || freeNear(host, lv[0] + 1, lv[1]);
      if (p && g.skinSets.length > 1) lever(host, p[0], p[1], g.id, 'skin', 'Change ' + g.name + ' figures');
    }
  };
  return g;
}

const CK = ['p', 'r', 'n', 'b', 'q', 'k'];
function chessSet(id, name, fn) { const ids = {}; CK.forEach((k, t) => { ids['w' + k] = fn(true, t); ids['b' + k] = fn(false, t); }); return { id, name, ids }; }
export const chess = board({ id: 'schach', name: 'Chess', aliases: ['chess'], srcArea: [33094, 32841, 33101, 32848], srcSpawn: [33098, 32850], srcLever: [33102, 32849],
  skins: (host, S) => {
    const ti = host.games._ids; const tib = [[ti.w_pawn, ti.w_rook, ti.w_knight, ti.w_bishop, ti.w_queen, ti.w_king], [ti.b_pawn, ti.b_rook, ti.b_knight, ti.b_bishop, ti.b_queen, ti.b_king]];
    return [chessSet('tibia', 'Tibia tokens', (w, t) => tib[w ? 0 : 1][t]), chessSet('wood', 'Wooden pieces', (w, t) => chessId('wood', w, t)), chessSet('marble', 'Marble pieces', (w, t) => chessId('marble', w, t)), chessSet('gold', 'Gold & silver', (w, t) => chessId('gold', w, t))];
  } });

export const muehle = board({
  id: 'muehle', name: 'Mill', aliases: ['mühle', 'mill'], srcArea: [33104, 32843, 33110, 32849], srcSpawn: [33107, 32851], srcLever: [33111, 32850],
  skins: (host, S) => STONE_SETS(S),
  setupExtra(host, S) { pile(host, ...S([33103, 32846]), CUSTOM.mill_white, 12, 'muehle'); pile(host, ...S([33111, 32846]), CUSTOM.mill_black, 12, 'muehle'); },
});

export const reversi = board({
  id: 'reversi', name: 'Reversi', aliases: ['othello'], srcArea: [33116, 32842, 33123, 32849], srcSpawn: [33120, 32851], srcLever: [33124, 32850],
  skins: (host, S) => [{ id: 'tibia', name: 'Tibia tokens', ids: { a: host.games._ids.reversi_a, b: host.games._ids.reversi_b } }, { id: 'stones', name: 'Stones', ids: { a: CUSTOM.mill_white, b: CUSTOM.mill_black } }],
  setupExtra(host, S) {
    const ids = host.games._ids; const w = host.world;
    for (const [x, y, id] of [[33119, 32845, ids.reversi_b], [33120, 32845, ids.reversi_a], [33119, 32846, ids.reversi_a], [33120, 32846, ids.reversi_b]]) put(w, ...S([x, y]), id, { tag: { zone: 'reversi' } });
    for (let i = 0; i < 30; i++) put(w, ...S([33124, 32843]), ids.reversi_a, { tag: { zone: 'reversi' } });
    for (let i = 0; i < 30; i++) put(w, ...S([33124, 32847]), ids.reversi_b, { tag: { zone: 'reversi' } });
  },
});
reversi.onUse = function (host, c, it, x, y) {
  const k = this.kindOf && this.kindOf(it.id); if (!k || !it.tag || it.tag.zone !== 'reversi') return false;
  if (!inRect(this.area, x, y)) return false;
  host.transform(it.u, this.cur(k === 'a' ? 'b' : 'a')); host.effect(x, y, 13); return true;
};

export const ttt = board({
  id: 'ttt', name: 'Tic-Tac-Toe', aliases: ['tictactoe', 'tic'], layoutKey: 'ttt', srcArea: [33105, 32866, 33111, 32868], srcSpawn: [33108, 32865], srcLever: [33113, 32867],
  skins: (host, S) => [{ id: 'xo', name: 'X and O', ids: { x: CUSTOM.ttt_x, o: CUSTOM.ttt_o } }, { id: 'gems', name: 'Rubies & sapphires', ids: { x: S(2147), o: S(2146) } }, { id: 'coins', name: 'Gold & crystal coins', ids: { x: S(2148), o: S(2160) } }],
  setupExtra(host, S) { for (const x of [33104, 33112]) { pile(host, ...S([x, 32866]), CUSTOM.ttt_x, 10, 'ttt'); pile(host, ...S([x, 32868]), CUSTOM.ttt_o, 10, 'ttt'); } },
});

export const c4 = board({
  id: '4gewinnt', name: 'Connect Four', aliases: ['vier', 'viergewinnt', 'c4', 'connect4'], layoutKey: 'c4', srcArea: [33105, 32857, 33111, 32863], srcSpawn: [33108, 32864], srcLever: [33113, 32860],
  skins: (host, S) => [{ id: 'discs', name: 'Red & yellow discs', ids: { r: CUSTOM.c4_red, y: CUSTOM.c4_yellow } }, { id: 'gems', name: 'Rubies & topazes', ids: { r: S(2147), y: S(9970) } }, { id: 'coins', name: 'Gold & platinum coins', ids: { r: S(2148), y: S(2152) } }],
  setupExtra(host, S) { pile(host, ...S([33104, 32858]), CUSTOM.c4_red, 21, '4gewinnt'); pile(host, ...S([33112, 32858]), CUSTOM.c4_yellow, 21, '4gewinnt'); },
});
c4.onMove = function (host, c, it, m) {
  if (!inRect(this.area, m.x, m.y) || inRect(this.area, m.fx, m.fy)) return true;
  const isPiece = id => !!this.kindOf(id);
  if (!isPiece(it.id)) return true;
  m.count = 1;
  let y = this.area[3]; while (y >= this.area[1]) { const t = host.world.tile(m.x, y); if (!t || !t.some(i => isPiece(i.id))) break; y--; }
  if (y < this.area[1]) { host.msg(c.id, 'This column is full.'); return false; }
  m.y = y; return true;
};

export default [chess, muehle, reversi, ttt, c4];
