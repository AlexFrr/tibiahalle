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
    }
  };
  return g;
}

const CK = ['p', 'r', 'n', 'b', 'q', 'k'];
function chessSet(id, name, fn) { const ids = {}; CK.forEach((k, t) => { ids['w' + k] = fn(true, t); ids['b' + k] = fn(false, t); }); return { id, name, ids }; }
export const chess = board({ id: 'schach', name: 'Chess', aliases: ['chess'], srcArea: [33094, 32841, 33101, 32848], srcSpawn: [33098, 32850], srcLever: [33102, 32849],
  skins: (host, S) => {
    const ti = host.games._ids; const tib = [[ti.w_pawn, ti.w_rook, ti.w_knight, ti.w_bishop, ti.w_queen, ti.w_king], [ti.b_pawn, ti.b_rook, ti.b_knight, ti.b_bishop, ti.b_queen, ti.b_king]];
    return [chessSet('marble', 'Marble pieces', (w, t) => chessId('marble', w, t)), chessSet('tibia', 'Tibia tokens', (w, t) => tib[w ? 0 : 1][t]), chessSet('wood', 'Wooden pieces', (w, t) => chessId('wood', w, t)), chessSet('gold', 'Gold & silver', (w, t) => chessId('gold', w, t))];
  } });

export const muehle = board({
  id: 'muehle', name: 'Mill', aliases: ['mühle', 'mill'], srcArea: [33104, 32843, 33110, 32849], srcSpawn: [33107, 32851], srcLever: [33111, 32850],
  skins: (host, S) => STONE_SETS(S),
  setupExtra(host, S) { pile(host, ...S([33103, 32846]), CUSTOM.mill_white, 12, 'muehle'); pile(host, ...S([33111, 32846]), CUSTOM.mill_black, 12, 'muehle'); },
});

export const reversi = board({
  id: 'reversi', name: 'Reversi', aliases: ['othello'], srcArea: [33116, 32842, 33123, 32849], srcSpawn: [33120, 32851], srcLever: [33124, 32850],
  skins: (host, S) => [{ id: 'tibia', name: 'Tibia tokens', ids: { a: host.games._ids.reversi_a, b: host.games._ids.reversi_b } }, { id: 'stones', name: 'Stones', ids: { a: CUSTOM.go_white, b: CUSTOM.go_black } }],
  setupExtra(host, S) {
    const ids = host.games._ids; const w = host.world;
    for (const [x, y, id] of [[33119, 32845, ids.reversi_b], [33120, 32845, ids.reversi_a], [33119, 32846, ids.reversi_a], [33120, 32846, ids.reversi_b]]) put(w, ...S([x, y]), id, { tag: { zone: 'reversi' } });
    for (let i = 0; i < 30; i++) put(w, ...S([33124, 32843]), ids.reversi_a, { tag: { zone: 'reversi' } });
    for (let i = 0; i < 30; i++) put(w, ...S([33124, 32847]), ids.reversi_b, { tag: { zone: 'reversi' } });
  },
});
// automatic rules: only legal moves, enclosed stones flip by themselves, turns alternate (pass if you cannot move)
const RDIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
reversi.stoneAt = function (host, x, y) { const t = host.world.tile(x, y); if (!t) return null; for (const i of t) { const k = this.kindOf(i.id); if (k) return { k, u: i.u }; } return null; }; // stones split off a pile have no zone tag – count every stone
reversi.flipsFor = function (host, x, y, k) {
  if (!inRect(this.area, x, y) || this.stoneAt(host, x, y)) return [];
  const out = [];
  for (const [dx, dy] of RDIRS) { const line = []; let cx = x + dx, cy = y + dy;
    while (inRect(this.area, cx, cy)) { const s = this.stoneAt(host, cx, cy); if (!s) { line.length = 0; break; } if (s.k === k) break; line.push(s.u); cx += dx; cy += dy; }
    if (line.length && inRect(this.area, cx, cy) && (this.stoneAt(host, cx, cy) || {}).k === k) out.push(...line); }
  return out;
};
reversi.hasMove = function (host, k) { const [x0, y0, x1, y1] = this.area; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.flipsFor(host, x, y, k).length) return true; return false; };
reversi.colName = function (host, k) { return (this.cur(k) === CUSTOM.go_white || k === 'a') ? 'White' : 'Black'; };
reversi.onMove = function (host, c, it, m) {
  const k = this.kindOf && this.kindOf(it.id); if (!k || !inRect(this.area, m.x, m.y)) { this._pend = null; return true; }
  m.count = 1;
  if (m.fx !== undefined && inRect(this.area, m.fx, m.fy)) { host.msg(c.id, 'Stones on the board stay where they are.'); return false; }
  if (this.stoneAt(host, m.x, m.y)) { host.msg(c.id, 'There is already a stone.'); return false; }
  if (this.next && k !== this.next && this.hasMove(host, this.next)) { host.msg(c.id, "It is " + this.colName(host, this.next) + "'s turn."); return false; }
  const f = this.flipsFor(host, m.x, m.y, k); if (!f.length) { host.msg(c.id, 'Not a valid move for ' + this.colName(host, k) + ' – you must enclose at least one line of the other colour (the rings on the board show the possible fields).'); return false; }
  this._pend = { u: m.u, k, f }; return true;
};
reversi.afterMove = function (host, c, it, m) {
  const p = this._pend; this._pend = null; if (!p || !inRect(this.area, m.x, m.y)) return;
  const id = this.cur(p.k); const placed = this.stoneAt(host, m.x, m.y); if (placed && host.world.findItem(placed.u)) host.transform(placed.u, id);
  p.f.forEach((u, i) => host.later(80 * i, () => { if (host.world.findItem(u)) { const f = host.world.findItem(u); host.transform(u, id); host.effect(f.x, f.y, 13); } }));
  const o = p.k === 'a' ? 'b' : 'a';
  host.later(80 * p.f.length + 100, () => {
    if (this.hasMove(host, o)) { this.next = o; this.syncTurn(host); return; }
    if (this.hasMove(host, p.k)) { this.next = p.k; this.syncTurn(host); host.sayAt(m.x, m.y, this.colName(host, o) + ' cannot move – ' + this.colName(host, p.k) + ' again!', 'orange'); return; }
    let na = 0, nb = 0; const [x0, y0, x1, y1] = this.area; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const s = this.stoneAt(host, x, y); if (s) s.k === 'a' ? na++ : nb++; }
    const txt = na === nb ? 'Draw ' + na + ':' + nb + '!' : (na > nb ? this.colName(host, 'a') : this.colName(host, 'b')) + ' wins ' + Math.max(na, nb) + ':' + Math.min(na, nb) + '!';
    host.sayAt(m.x, m.y, 'Game over – ' + txt, 'green'); host.effect(m.x, m.y, 30); this.next = null; this.syncTurn(host);
  });
};
reversi.onReset = function (host) { this.next = null; this._pend = null; if (host) this.syncTurn(host); };
// whose turn + 60 s limit (then the other colour may move)
reversi.syncTurn = function (host) {
  clearTimeout(this._tt); const tid = this._tid = (this._tid || 0) + 1;
  const moves = []; if (this.next) { const [x0, y0, x1, y1] = this.area; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.flipsFor(host, x, y, this.next).length) moves.push([x, y]); }
  host.emit({ t: 'setting', k: 'reversiTurn', v: this.next ? { turn: this.colName(host, this.next), area: this.area, until: Date.now() + 60000, moves } : null });
  if (!this.next) return;
  this._tt = host.later(60000, () => { if (this._tid !== tid || !this.next) return; const o = this.next === 'a' ? 'b' : 'a';
    if (!this.hasMove(host, o)) return; host.sayAt(this.spawn[0], this.spawn[1], this.colName(host, this.next) + ' took too long – ' + this.colName(host, o) + "'s turn.", 'orange'); this.next = o; this.syncTurn(host); });
};
// click (right-click) an empty field = place a stone of the colour whose turn it is
reversi.clickPlace = function (host, c, x, y) {
  if (!inRect(this.area, x, y) || this.stoneAt(host, x, y)) return false;
  const k = this.next || 'b';
  const f = this.flipsFor(host, x, y, k);
  if (!f.length) { host.msg(c.id, 'Not a valid move for ' + this.colName(host, k) + ' here – the rings show the possible fields.'); return true; }
  const ni = host.addItem(x, y, this.cur(k), { tag: { zone: 'reversi' } });
  this._pend = { k, f }; this.afterMove(host, c, null, { x, y }); return true;
};
reversi.onUse = function (host, c, it, x, y) {
  if (!this.kindOf(it.id) && inRect(this.area, x, y)) return this.clickPlace(host, c, x, y);
  const k = this.kindOf && this.kindOf(it.id); if (!k || !inRect(this.area, x, y)) return false;
  host.msg(c.id, 'Stones flip by themselves now – right-click an empty field (or drag a stone) to play.'); return true;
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

// ---- win detection (Tic-Tac-Toe, Connect Four) ----
function pieceAt(g, host, x, y) { const t = host.world.tile(x, y); if (!t) return null; for (let i = t.length - 1; i >= 0; i--) { const k = g.kindOf(t[i].id); if (k) return k; } return null; }
function findLine(g, host, r, n) {
  for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) {
    const k = pieceAt(g, host, x, y); if (!k) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cells = [[x, y]]; for (let i = 1; i < n; i++) { const a = x + dx * i, b = y + dy * i; if (a < r[0] || a > r[2] || b < r[1] || b > r[3] || pieceAt(g, host, a, b) !== k) break; cells.push([a, b]); }
      if (cells.length === n) return { k, cells };
    }
  }
  return null;
}
function announce(g, host, key, res, label, c) {
  g.won = g.won || {}; if (g.won[key]) return; g.won[key] = true;
  for (const [x, y] of res.cells) host.effect(x, y, 30);
  const mid = res.cells[Math.floor(res.cells.length / 2)];
  host.sayAt(mid[0], mid[1], label(res.k) + ' wins!', 'red');
  host.msgAll(g.name + ': ' + label(res.k) + ' wins' + (c ? ' (' + c.name + ' placed the last piece)' : '') + '! Pull the lever to play again.', 'green');
}
ttt.boards = () => { const a = ttt.area; return [[a[0], a[1], a[0] + 2, a[3]], [a[2] - 2, a[1], a[2], a[3]]]; };
ttt.afterMove = function (host, c) { if (!this.kindOf) return; this.boards().forEach((r, i) => { const res = findLine(this, host, r, 3); if (res) announce(this, host, 'b' + i, res, k => k === 'x' ? 'X' : 'O', c); else if (this.won) delete this.won['b' + i]; }); };
c4.afterMove = function (host, c) { if (!this.kindOf) return; const res = findLine(this, host, this.area, 4); if (res) announce(this, host, 'main', res, k => k === 'r' ? 'Red' : 'Yellow', c); else if (this.won) delete this.won.main; };
for (const g of [ttt, c4]) g.onReset = () => { g.won = {}; };

export default [chess, muehle, reversi, ttt, c4];
