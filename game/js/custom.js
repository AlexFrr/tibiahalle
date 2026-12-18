// Custom items that do not exist in Tibia (IDs from 100000). Drawn at 4x and scaled down (smooth, "HD" look).
const PAL = { r: ['#ff8a8a', '#e02424', '#6e0808'], b: ['#8cc4ff', '#1f6fe0', '#0a2a66'], g: ['#9af59a', '#1fae3a', '#0a4f17'], y: ['#fff59a', '#f2c21a', '#7a5800'] };
export const CUSTOM = { c4_red: 100021, c4_yellow: 100022, ttt_x: 100031, ttt_o: 100032, mill_white: 100041, mill_black: 100042, go_white: 100045, go_black: 100046,
  uno_r: 100100, uno_b: 100101, uno_g: 100102, uno_y: 100103, uno_w: 100104, uno_deck: 100105,
  mem_back: 100200, mine_cover: 100210, mine_n1: 100211, mine_bomb: 100219, mine_flag: 100220, mine_open: 100221,
  dame_w: 100230, dame_r: 100231, dame_wk: 100232, dame_rk: 100233, bomb: 100240, trail0: 100700, line0: 100800, circle0: 100840, goalN0: 100850, goalS0: 100853, spot: 100856 };
export const TRAIL_COLORS = ['#35e0ff', '#ff4fd8', '#ffe23a', '#59ff5a', '#ff7a2a', '#a88bff', '#ffffff', '#ff3b3b'];
// Chess sets: id = 100300 + set*20 + color*10 + type  (type: 0 pawn 1 rook 2 knight 3 bishop 4 queen 5 king)
export const CHESS_SETS = ['wood', 'marble', 'gold'];
// Card items on the table: UNO 100500.., French cards 100600..
export const UNO_COL = ['r', 'b', 'g', 'y'], UNO_VAL = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2'];
export function unoItem(card) { if (card.c === 'w') return card.v === '+4' ? 100553 : 100552; return 100500 + UNO_COL.indexOf(card.c) * 13 + UNO_VAL.indexOf(card.v); }
export const FR_SUITS = ['c', 's', 'h', 'd'], FR_RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export function frItem(card) { return card ? 100600 + FR_SUITS.indexOf(card.s) * 13 + FR_RANKS.indexOf(card.r) : 100660; }
export function chessId(set, white, type) { return 100300 + CHESS_SETS.indexOf(set) * 20 + (white ? 0 : 10) + type; }

function hd(drawFn) { return ctx => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.scale(4, 4); drawFn(x); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; const h = document.createElement('canvas'); h.width = h.height = 64; h.getContext('2d').drawImage(c, 0, 0, 64, 64); ctx.drawImage(h, 0, 0, 32, 32); }; }
function shadow(ctx, x, y, rx, ry) { ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }

function pawn(ctx, [hi, mid, dark]) {
  shadow(ctx, 18, 28.2, 10.5, 3.2);
  const body = ctx.createLinearGradient(6, 0, 26, 0); body.addColorStop(0, hi); body.addColorStop(0.35, mid); body.addColorStop(0.75, mid); body.addColorStop(1, dark);
  ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  // base plate
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(16, 26.2, 10, 3.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.rect(6, 23.6, 20, 2.6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(6, 23.6); ctx.lineTo(6, 26.2); ctx.moveTo(26, 23.6); ctx.lineTo(26, 26.2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(16, 23.6, 10, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // body (bell shape)
  ctx.beginPath(); ctx.moveTo(8.2, 23.4); ctx.bezierCurveTo(10.5, 20.5, 13, 17.5, 13.2, 13.2); ctx.lineTo(18.8, 13.2); ctx.bezierCurveTo(19, 17.5, 21.5, 20.5, 23.8, 23.4); ctx.closePath(); ctx.fill(); ctx.stroke();
  // collar
  ctx.beginPath(); ctx.ellipse(16, 13.4, 5.6, 1.9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // head
  const head = ctx.createRadialGradient(13.6, 6.4, 0.6, 16, 8.4, 6.2); head.addColorStop(0, '#ffffff'); head.addColorStop(0.22, hi); head.addColorStop(0.68, mid); head.addColorStop(1, dark);
  ctx.fillStyle = head; ctx.beginPath(); ctx.arc(16, 8.4, 5.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // highlights
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(11.6, 20.5, 0.9, 2.6, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(10.5, 24.6, 2.2, 0.8, 0, 0, Math.PI * 2); ctx.fill();
}
function crown(ctx, [hi, mid, dark]) {
  shadow(ctx, 17.5, 27.6, 11.5, 3);
  const gc = ctx.createRadialGradient(14, 12, 1, 16, 16, 10); gc.addColorStop(0, hi); gc.addColorStop(0.6, mid); gc.addColorStop(1, dark);
  ctx.fillStyle = gc; ctx.beginPath(); ctx.ellipse(16, 17, 8.5, 7, 0, Math.PI, 0); ctx.fill();
  const gg = ctx.createLinearGradient(5, 0, 27, 0); gg.addColorStop(0, '#fff3a6'); gg.addColorStop(0.4, '#f2c230'); gg.addColorStop(1, '#8a5a00');
  ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(5, 26); ctx.lineTo(5, 14); ctx.lineTo(9.5, 19); ctx.lineTo(12.5, 10); ctx.lineTo(16, 18); ctx.lineTo(19.5, 10); ctx.lineTo(22.5, 19); ctx.lineTo(27, 14); ctx.lineTo(27, 26); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,30,0,0.85)'; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.fillStyle = '#7a4d00'; ctx.fillRect(5, 23, 22, 1);
  for (const [x, y, r] of [[16, 21.5, 2.2], [9.5, 22, 1.5], [22.5, 22, 1.5]]) { ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x - r / 3, y - r / 3, r / 3, 0, Math.PI * 2); ctx.fill(); }
  for (const [x, y] of [[5, 13.5], [12.5, 9.5], [19.5, 9.5], [27, 13.5]]) { ctx.fillStyle = '#fff8d0'; ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill(); }
}
function disc(ctx, hi, mid, dark, r = 11, mark) {
  shadow(ctx, 17.5, 19, r, r * 0.9);
  const g = ctx.createRadialGradient(12, 11, 1, 16, 16, r + 1); g.addColorStop(0, hi); g.addColorStop(0.55, mid); g.addColorStop(1, dark);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(16, 16, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.arc(16, 16, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  if (mark === 'crown') { ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#6a4600'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(10, 19); ctx.lineTo(10, 13); ctx.lineTo(13, 16); ctx.lineTo(16, 11.5); ctx.lineTo(19, 16); ctx.lineTo(22, 13); ctx.lineTo(22, 19); ctx.closePath(); ctx.fill(); ctx.stroke(); }
}
function cross(ctx, color, dark) { ctx.lineCap = 'round'; for (const [w, c, o] of [[7, 'rgba(0,0,0,0.35)', 1.5], [7, dark, 0], [4, color, 0]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(8 + o, 8 + o); ctx.lineTo(24 + o, 24 + o); ctx.moveTo(24 + o, 8 + o); ctx.lineTo(8 + o, 24 + o); ctx.stroke(); } }
function ring(ctx, color, dark) { for (const [w, c, o] of [[7, 'rgba(0,0,0,0.35)', 1.5], [7, dark, 0], [4, color, 0]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(16 + o, 16 + o, 8.5, 0, Math.PI * 2); ctx.stroke(); } }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
const UNO_LBL = v => ({ skip: '\u2298', rev: '\u21C4', '+2': '+2', '+4': '+4', wild: '\u2605' }[v] || v);
const SUIT_SYM = { c: '\u2663', s: '\u2660', h: '\u2665', d: '\u2666' };
function tableCard(ctx, bg, fg, label, sub) {
  shadow(ctx, 17, 27, 9, 2.5);
  ctx.save(); ctx.translate(16, 16); ctx.rotate(-0.18); ctx.translate(-16, -16);
  rr(ctx, 8.5, 3.5, 16, 23, 2.5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 0.8; ctx.stroke();
  if (bg) { rr(ctx, 10, 5, 13, 20, 2); ctx.fillStyle = bg; ctx.fill(); }
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.font = 'bold ' + (label.length > 2 ? 7 : 9) + 'px Arial'; ctx.fillText(label, 16.5, sub ? 13.5 : 18);
  if (sub) { ctx.font = '11px "Segoe UI Symbol", "DejaVu Sans", serif'; ctx.fillText(sub, 16.5, 23.5); }
  ctx.restore();
}
function miniCard(ctx, color) {
  shadow(ctx, 17, 27, 9, 2.5);
  ctx.save(); ctx.translate(16, 16); ctx.rotate(-0.25); ctx.translate(-16, -16);
  rr(ctx, 9, 4, 15, 22, 2.5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 0.8; ctx.stroke();
  rr(ctx, 10.5, 5.5, 12, 19, 2); if (color === 'w') { const g = ctx.createLinearGradient(10, 5, 22, 25); g.addColorStop(0, '#e02424'); g.addColorStop(0.33, '#f2c21a'); g.addColorStop(0.66, '#1fae3a'); g.addColorStop(1, '#1f6fe0'); ctx.fillStyle = g; } else ctx.fillStyle = PAL[color][1]; ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(16.5, 15, 4.5, 7, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color === 'w' ? '#000' : PAL[color][2]; ctx.font = 'bold 9px Arial'; ctx.textAlign = 'center'; ctx.fillText('U', 16.5, 18.2);
  ctx.restore();
}
function cardBack(ctx) {
  shadow(ctx, 17, 27, 12, 3);
  rr(ctx, 4, 5, 24, 22, 3); ctx.fillStyle = '#2b3d8f'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke();
  rr(ctx, 6.5, 7.5, 19, 17, 2); ctx.strokeStyle = '#d8b44a'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#d8b44a'; ctx.font = 'bold 12px Georgia'; ctx.textAlign = 'center'; ctx.fillText('?', 16, 20.5);
}
function coverTile(ctx) {
  const g = ctx.createLinearGradient(2, 2, 30, 30); g.addColorStop(0, '#d9d9d9'); g.addColorStop(1, '#8c8c8c');
  ctx.fillStyle = g; ctx.fillRect(2, 2, 28, 28);
  ctx.fillStyle = '#f4f4f4'; ctx.fillRect(2, 2, 28, 2.5); ctx.fillRect(2, 2, 2.5, 28);
  ctx.fillStyle = '#5a5a5a'; ctx.fillRect(2, 27.5, 28, 2.5); ctx.fillRect(27.5, 2, 2.5, 28);
}
function openTile(ctx) { ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(1, 1, 30, 30); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(1.5, 1.5, 29, 29); }
const NUMCOL = ['', '#1f4fd6', '#1a8a1a', '#d01818', '#0a1f7a', '#7a0a0a', '#0a7a7a', '#000', '#666'];
function number(ctx, n) { openTile(ctx); ctx.font = 'bold 20px Arial'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.strokeText(String(n), 16, 23); ctx.fillStyle = NUMCOL[n]; ctx.fillText(String(n), 16, 23); }
function bomb(ctx, lit) {
  shadow(ctx, 17, 27, 9, 2.8);
  const g = ctx.createRadialGradient(12.5, 14, 1, 15, 18, 10); g.addColorStop(0, '#9a9a9a'); g.addColorStop(0.4, '#333'); g.addColorStop(1, '#050505');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(15, 18.5, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#555'; ctx.fillRect(17.5, 8.5, 5, 4);
  ctx.strokeStyle = '#a0743a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(20, 8.5); ctx.quadraticCurveTo(22, 4, 25.5, 4.5); ctx.stroke();
  if (lit) { ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.arc(26, 4.5, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff6a00'; ctx.beginPath(); ctx.arc(26, 4.5, 1.2, 0, Math.PI * 2); ctx.fill(); }
}
function flag(ctx) { openTile(ctx); ctx.fillStyle = '#333'; ctx.fillRect(14, 7, 2, 18); ctx.fillStyle = '#e02424'; ctx.beginPath(); ctx.moveTo(16, 7); ctx.lineTo(25, 11); ctx.lineTo(16, 15); ctx.fill(); ctx.fillStyle = '#333'; ctx.fillRect(10, 24, 10, 2); }


const CHESS_GLYPH = ['\u265F', '\u265C', '\u265E', '\u265D', '\u265B', '\u265A'];
const CHESS_NAME = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'];
const CHESS_PAL = {
  wood: [['#fff1d2', '#e0b878', '#9a6a30', '#4a2c10'], ['#b07a48', '#6a3e1c', '#2a1606', '#f0d0a0']],
  marble: [['#ffffff', '#e6e6e6', '#9a9a9a', '#3a3a3a'], ['#4a4a4a', '#1a1a1a', '#030303', '#7a7a7a']],
  gold: [['#fff6b0', '#f2c230', '#8a5a00', '#3a2400'], ['#ffffff', '#c8c8c8', '#6a6a6a', '#202020']],
};
function chessPiece(ctx, set, white, type) {
  const [hi, mid, dark, line] = CHESS_PAL[set][white ? 0 : 1];
  shadow(ctx, 17, 28, 10.5, 2.8);
  // pedestal
  const pg = ctx.createLinearGradient(6, 0, 26, 0); pg.addColorStop(0, hi); pg.addColorStop(0.5, mid); pg.addColorStop(1, dark);
  ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(16, 26.5, 9.5, 2.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 0.7; ctx.stroke();
  // glyph
  ctx.font = '25px "Segoe UI Symbol", "DejaVu Sans", "Noto Sans Symbols2", serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const g = ctx.createLinearGradient(8, 4, 24, 28); g.addColorStop(0, hi); g.addColorStop(0.45, mid); g.addColorStop(1, dark);
  const ch = CHESS_GLYPH[type] + '\uFE0E';
  ctx.lineJoin = 'round'; ctx.lineWidth = 2.2; ctx.strokeStyle = line; ctx.strokeText(ch, 16, 26);
  ctx.fillStyle = g; ctx.fillText(ch, 16, 26);
  ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = white ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.09)'; ctx.fillRect(6, 4, 7, 22); ctx.globalCompositeOperation = 'source-over';
}

export function registerCustom(things) {
  const order = ['r', 'b', 'g', 'y']; const names = {}; const NM = { r: 'red', b: 'blue', g: 'green', y: 'yellow' };
  const add = (id, a, fn, name) => { things.addCustom(id, a, hd(fn)); names[id] = name; };
  order.forEach((c, i) => {
    add(100001 + i, {}, ctx => pawn(ctx, PAL[c]), 'a ' + NM[c] + ' pawn');
    add(100011 + i, {}, ctx => crown(ctx, PAL[c]), 'a ' + NM[c] + ' crown');
    add(CUSTOM.uno_r + i, {}, ctx => miniCard(ctx, c), 'the Uno discard pile (' + NM[c] + ')');
  });
  add(CUSTOM.uno_w, {}, ctx => miniCard(ctx, 'w'), 'the Uno discard pile');
  add(CUSTOM.uno_deck, {}, cardBack, 'the Uno deck');
  add(CUSTOM.c4_red, { stackable: true }, ctx => disc(ctx, '#ff8a8a', '#d01818', '#5a0606'), 'a red game piece');
  add(CUSTOM.c4_yellow, { stackable: true }, ctx => disc(ctx, '#fff7a0', '#f0c419', '#7a5a00'), 'a yellow game piece');
  add(CUSTOM.ttt_x, { stackable: true }, ctx => cross(ctx, '#ff5050', '#5a0000'), 'a cross');
  add(CUSTOM.ttt_o, { stackable: true }, ctx => ring(ctx, '#5aa0ff', '#002060'), 'a circle');
  add(CUSTOM.mill_white, { stackable: true }, ctx => disc(ctx, '#ffffff', '#e4e0d8', '#8c877c', 9.5), 'a white stone');
  add(CUSTOM.mill_black, { stackable: true }, ctx => disc(ctx, '#7a7a7a', '#2a2a2a', '#000000', 9.5), 'a black stone');
  // Reversi: bigger stones, centred between the metal bars of the board floor (the bars sit ~4px up/left of the tile)
  add(CUSTOM.go_white, { stackable: true }, ctx => { ctx.translate(-4, -4); disc(ctx, '#ffffff', '#e4e0d8', '#8c877c', 12); }, 'a white stone');
  add(CUSTOM.go_black, { stackable: true }, ctx => { ctx.translate(-4, -4); disc(ctx, '#7a7a7a', '#2a2a2a', '#000000', 12); }, 'a black stone');
  add(CUSTOM.mem_back, {}, cardBack, 'a memory card');
  add(CUSTOM.mine_cover, {}, coverTile, 'a hidden field');
  for (let n = 1; n <= 8; n++) add(CUSTOM.mine_n1 + n - 1, {}, ctx => number(ctx, n), 'a field with the number ' + n);
  add(CUSTOM.mine_bomb, {}, ctx => { openTile(ctx); bomb(ctx, false); }, 'a mine');
  add(CUSTOM.mine_flag, {}, flag, 'a flag');
  add(CUSTOM.mine_open, {}, openTile, 'an empty field');
  add(CUSTOM.dame_w, {}, ctx => disc(ctx, '#fffaf0', '#e8dcc0', '#8a7a5a', 10.5), 'a white checkers piece');
  add(CUSTOM.dame_r, {}, ctx => disc(ctx, '#ff8a8a', '#b81818', '#4a0404', 10.5), 'a red checkers piece');
  add(CUSTOM.dame_wk, {}, ctx => disc(ctx, '#fffaf0', '#e8dcc0', '#8a7a5a', 10.5, 'crown'), 'a white checkers king');
  add(CUSTOM.dame_rk, {}, ctx => disc(ctx, '#ff8a8a', '#b81818', '#4a0404', 10.5, 'crown'), 'a red checkers king');
  add(CUSTOM.bomb, {}, ctx => bomb(ctx, true), 'a bomb');
  UNO_COL.forEach((c, ci) => UNO_VAL.forEach((v, vi) => add(100500 + ci * 13 + vi, {}, ctx => tableCard(ctx, PAL[c][1], '#fff', UNO_LBL(v)), 'an UNO card')));
  add(100552, {}, ctx => tableCard(ctx, '#222', '#ffd23a', UNO_LBL('wild')), 'an UNO wild card'); add(100553, {}, ctx => tableCard(ctx, '#222', '#ffd23a', '+4'), 'an UNO +4 card');
  FR_SUITS.forEach((su, si) => FR_RANKS.forEach((r, ri) => add(100600 + si * 13 + ri, {}, ctx => tableCard(ctx, null, su === 'h' || su === 'd' ? '#d01818' : '#111', r, SUIT_SYM[su]), 'a playing card')));
  add(100660, {}, cardBack, 'a card deck');
  for (const set of CHESS_SETS) for (const white of [true, false]) for (let t = 0; t < 6; t++) add(chessId(set, white, t), {}, ctx => chessPiece(ctx, set, white, t), 'a ' + (white ? 'white' : 'black') + ' ' + CHESS_NAME[t]);
  for (let m = 1; m < 32; m++) add(CUSTOM.line0 + m, {}, ctx => pitchLine(ctx, m), 'a chalk line');
  for (let i = 0; i < 9; i++) add(CUSTOM.circle0 + i, {}, ctx => pitchCircle(ctx, i), 'a chalk line');
  for (let i = 0; i < 3; i++) { add(CUSTOM.goalN0 + i, {}, ctx => goalNet(ctx, i, true), 'a goal'); add(CUSTOM.goalS0 + i, {}, ctx => goalNet(ctx, i, false), 'a goal'); }
  add(CUSTOM.spot, {}, ctx => { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(16, 16, 3, 0, 7); ctx.fill(); }, 'the centre spot');
  TRAIL_COLORS.forEach((col, i) => add(CUSTOM.trail0 + i, { notWalkable: true }, ctx => trail(ctx, col), 'a light trail'));
  return names;
}
function pitchLine(ctx, m) {
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  if (m & 1) ctx.fillRect(0, 1, 32, 2); if (m & 4) ctx.fillRect(0, 29, 32, 2); if (m & 8) ctx.fillRect(1, 0, 2, 32); if (m & 2) ctx.fillRect(29, 0, 2, 32); if (m & 16) ctx.fillRect(0, 15, 32, 2);
}
function pitchCircle(ctx, i) { const cx = 16 - ((i % 3) - 1) * 32, cy = 16 - (Math.floor(i / 3) - 1) * 32; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 42, 0, 7); ctx.stroke(); if (i === 3 || i === 5 || i === 4) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(0, 15, 32, 2); } }
function goalNet(ctx, i, north) {
  ctx.fillStyle = 'rgba(30,30,30,0.25)'; ctx.fillRect(0, 0, 32, 32);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
  for (let k = 2; k < 32; k += 5) { ctx.beginPath(); ctx.moveTo(k + .5, 0); ctx.lineTo(k + .5, 32); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, k + .5); ctx.lineTo(32, k + .5); ctx.stroke(); }
  ctx.fillStyle = '#f4f4f4'; const y = north ? 26 : 2; ctx.fillRect(0, y, 32, 4); ctx.fillStyle = '#999'; ctx.fillRect(0, y + (north ? 3 : 0), 32, 1);
  if (i === 0) ctx.fillRect(0, 0, 4, 32); if (i === 2) ctx.fillRect(28, 0, 4, 32);
}
function trail(ctx, col) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(2, 2, 28, 28);
  ctx.shadowColor = col; ctx.shadowBlur = 8; ctx.fillStyle = col; ctx.globalAlpha = 0.55; ctx.fillRect(5, 5, 22, 22);
  ctx.globalAlpha = 1; ctx.shadowBlur = 4; ctx.fillStyle = col; ctx.fillRect(9, 9, 14, 14);
  ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(12, 12, 8, 8);
}
