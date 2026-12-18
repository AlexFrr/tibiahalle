// Ludo – board from the OT map (3 pieces per color), placed via layout.json
import { put, tagZone, lever, stdReset, shiftRect, shiftPt } from './common.js';

const COL = ['r', 'b', 'g', 'y'];
const COLNAME = { r: 'Red', b: 'Blue', g: 'Green', y: 'Yellow' };
const COLWORD = { rot: 'r', red: 'r', blau: 'b', blue: 'b', gruen: 'g', grün: 'g', green: 'g', gelb: 'y', yellow: 'y' };
const START = { r: 0, b: 8, g: 16, y: 24 };
// Source coordinates (old OT map); shifted in setup()
const SRC = {
  RING: [[33068, 32852], [33069, 32852], [33070, 32852], [33071, 32852], [33071, 32851], [33071, 32850], [33071, 32849], [33072, 32849],
    [33073, 32849], [33073, 32850], [33073, 32851], [33073, 32852], [33074, 32852], [33075, 32852], [33076, 32852], [33076, 32853],
    [33076, 32854], [33075, 32854], [33074, 32854], [33073, 32854], [33073, 32855], [33073, 32856], [33073, 32857], [33072, 32857],
    [33071, 32857], [33071, 32856], [33071, 32855], [33071, 32854], [33070, 32854], [33069, 32854], [33068, 32854], [33068, 32853]],
  HOME: { r: [[33069, 32853], [33070, 32853], [33071, 32853]], b: [[33072, 32850], [33072, 32851], [33072, 32852]], g: [[33075, 32853], [33074, 32853], [33073, 32853]], y: [[33072, 32856], [33072, 32855], [33072, 32854]] },
  HOUSE: { r: [[33068, 32849], [33069, 32849], [33068, 32850]], b: [[33075, 32849], [33076, 32849], [33076, 32850]], g: [[33076, 32856], [33075, 32857], [33076, 32857]], y: [[33068, 32856], [33068, 32857], [33069, 32857]] },
  CENTER: [33072, 32853], AREA: [33066, 32847, 33078, 32858], LEVER_RESET: [33078, 32850], LEVER_SKIN: [33078, 32856], SPAWN: [33079, 32853],
};
let RING, HOME, HOUSE, CENTER;
const LAST = 34;

export const SKINS = [{ id: 'hd', name: 'Classic pawns', ids: () => ({ r: 100001, b: 100002, g: 100003, y: 100004 }) }];

const game = {
  id: 'ludo', name: 'Ludo', aliases: ['mensch', 'maedn'], area: SRC.AREA, spawn: SRC.SPAWN,
  help: '/ludo auto on|off, /ludo color <red|blue|green|yellow>, /ludo bot <color> (computer player), /ludo rules',
  rolls: new Map(), owners: {}, busy: false, actions: {}, remoteUse: true,
  setup(host) {
    const d = (host.layout.ludo || {}).d || [0, 0];
    RING = SRC.RING.map(p => shiftPt(p, d)); CENTER = shiftPt(SRC.CENTER, d);
    HOME = {}; HOUSE = {}; for (const c of COL) { HOME[c] = SRC.HOME[c].map(p => shiftPt(p, d)); HOUSE[c] = SRC.HOUSE[c].map(p => shiftPt(p, d)); }
    this.area = shiftRect(SRC.AREA, d); this.spawn = shiftPt(SRC.SPAWN, d);
    this.rolls = new Map(); this.owners = {}; this.busy = false;
    const w = host.world, ids = host.games._ids;
    w.settings.ludoAuto = true; w.settings.ludoSkin = 'hd';
    for (const { x, y, item } of w.itemsWhere(i => [ids.ludo_r, ids.ludo_b, ids.ludo_g, ids.ludo_y].includes(i.id))) { const t = w.tile(x, y); t.splice(t.indexOf(item), 1); }
    const map = SKINS[0].ids(ids); let n = 0;
    for (const c of COL) for (const [x, y] of HOUSE[c]) put(w, x, y, map[c], { tag: { zone: 'ludo', color: c, n: n++ } });
    const t = w.tile(...CENTER); let die = t && t.find(i => i.id >= ids.die1 && i.id <= ids.die1 + 5);
    if (!die) die = put(w, CENTER[0], CENTER[1], ids.die1, {});
    die.tag = { zone: 'ludo', dice: true }; die.fix = 1;
    tagZone(w, 'ludo', this.area);
    lever(host, ...shiftPt(SRC.LEVER_RESET, d), 'ludo', 'reset', 'Reset Ludo');
    this.actions.reset = stdReset(this);
  },
  onReset(host) { this.dry = {}; this.rolls.clear(); for (const c of COL) if (!this.isBot(c)) delete this.owners[c]; this.busy = false; this.turn = null; this.sync(host); if (this.turnMode()) host.later(800, () => this.nextTurn(host, true)); },
  // ---- bots (NPC players) ----
  isBot(col) { return typeof this.owners[col] === 'string' && this.owners[col].startsWith('bot'); },
  hasBots() { return COL.some(c => this.isBot(c)); },
  botC(col) { return { id: 'bot' + col, name: COLNAME[col] + ' Bot', x: CENTER[0], y: CENTER[1] }; },
  setBot(host, col, on) {
    if (on) { if (this.owners[col] && !this.isBot(col)) return COLNAME[col] + ' is played by a person.'; this.owners[col] = 'bot' + col; }
    else if (this.isBot(col)) delete this.owners[col];
    host.emit({ t: 'setting', k: 'ludoBots', v: COL.filter(c => this.isBot(c)) });
    host.msgAll('Ludo: ' + COLNAME[col] + ' is ' + (on ? 'now played by a bot.' : 'no longer a bot.'), 'green');
    if (this.turnMode()) { if (!this.turn || !this.owners[this.turn]) this.nextTurn(host, true); else this.sync(host); } else { this.turn = null; this.sync(host); }
    return null;
  },
  active() { return COL.filter(c => this.owners[c]); },
  turnMode() { return this.active().length > 0; }, // as soon as somebody sits, it is always clear whose turn it is
  // seats + turn for the side panel / games window
  sync(host) { const seats = {}; for (const c of COL) { const o = this.owners[c]; seats[c] = !o ? null : this.isBot(c) ? 'Bot' : ((host.world.creatures.get(o) || {}).name || '?'); } host.emit({ t: 'setting', k: 'ludoSeats', v: { seats, turn: this.turn || null, until: this.turn && !this.isBot(this.turn) ? this._until || 0 : 0 } }); },
  // pulsing sparkles on the house of whoever's turn it is (while a person has to act)
  highlight(host) {
    clearTimeout(this._hl); const col = this.turn; if (!col) return;
    const tick = () => { if (this.turn !== col) return; const e = { r: 14, b: 13, g: 15, y: 8 }[col] || 8; for (const [x, y] of HOUSE[col]) host.effect(x, y, e); host.effect(...this.cellOf(col, 0), e); this._hl = host.later(2200, tick); };
    tick();
  },
  seat(host, col, pid, by) { // pid: player id, 'bot' or null
    const old = this.owners[col];
    if (pid === 'bot') return this.setBot(host, col, true);
    if (this.isBot(col)) delete this.owners[col];
    if (pid === null) { delete this.owners[col]; host.msgAll('Ludo: ' + COLNAME[col] + ' is free now.', 'green'); }
    else { for (const k of COL) if (this.owners[k] === pid) delete this.owners[k]; this.owners[col] = pid; const p = host.world.creatures.get(pid); host.msgAll('Ludo: ' + (p ? p.name : '?') + ' plays ' + COLNAME[col] + '.', 'green'); }
    if (this.turnMode()) { if (!this.turn || !this.owners[this.turn]) this.nextTurn(host, true); else this.sync(host); } else { this.turn = null; this.sync(host); }
    return null;
  },
  // nobody of this colour on the board (only house/goal) -> 2 tries to roll the 6
  noneOut(host, col) { return !this.pieces(host).some(({ x, y, item }) => item.tag.color === col && (p => p !== null && p >= 0 && p < 32)(this.progress(col, x, y))); },
  extraTry(host, col, v) { if (v === 6 || !this.noneOut(host, col)) { this.tries = {}; return false; } this.tries = this.tries || {}; const n = (this.tries[col] || 0) + 1; this.tries[col] = n; if (n >= 2) { this.tries[col] = 0; return false; } return true; },
  // pity rule: 3 turns in a row without any piece on the board -> on the 4th turn one piece comes out by itself
  pity(host, col) {
    this.dry = this.dry || {}; if ((this.dry[col] || 0) < 3 || !this.noneOut(host, col)) return;
    const h = this.pieces(host).find(({ x, y, item }) => item.tag.color === col && this.progress(col, x, y) === -1); if (!h) return;
    const t = this.target(host, col, -1, 6); if (t.err) return;
    if (t.hit && host.world.findItem(t.hit.u)) { const fh = this.freeHouse(host, t.hit.tag.color); if (fh) host.moveItem(t.hit.u, fh[0], fh[1]); }
    host.moveItem(h.item.u, t.x, t.y); host.effect(t.x, t.y, 30); this.dry[col] = 0;
    host.msgAll('Ludo: ' + COLNAME[col] + ' had no piece out for 3 turns – one piece comes out for free!', 'green');
  },
  nextTurn(host, keep) {
    this.tries = {};
    const act = this.active(); if (!this.turnMode()) { this.turn = null; this.sync(host); return; }
    if (!keep || !act.includes(this.turn)) { const i = act.indexOf(this.turn); this.turn = act[(i + 1) % act.length]; }
    const who = this.isBot(this.turn) ? this.botC(this.turn).name : ((host.world.creatures.get(this.owners[this.turn]) || {}).name || '?');
    host.sayAt(CENTER[0], CENTER[1] - 1, COLNAME[this.turn] + "'s turn (" + who + ')', 'orange');
    this.pity(host, this.turn);
    this._until = Date.now() + 60000; this.sync(host); this.highlight(host);
    if (this.isBot(this.turn)) host.later(1100, () => this.botPlay(host, this.turn));
    else { const pid = this.owners[this.turn]; host.msg(pid, 'Ludo: your turn (' + COLNAME[this.turn] + ') – right-click the die!', 'green');
      // 60 s limit for people: then the next one may play
      const col = this.turn, tid = this._tid = (this._tid || 0) + 1; clearTimeout(this._tt);
      this._tt = host.later(60000, () => { if (this._tid !== tid || this.turn !== col || this.busy) return; host.msgAll('Ludo: ' + COLNAME[col] + ' took longer than 60 s – next player.', 'orange'); this.rolls.delete(this.owners[col]); this.nextTurn(host); }); }
  },
  turnDone(host, col, six) { if (!this.turn) return; if (!six) { this.dry = this.dry || {}; this.dry[col] = this.noneOut(host, col) ? (this.dry[col] || 0) + 1 : 0; } if (six) { if (this.isBot(col)) host.later(900, () => this.botPlay(host, col)); return; } host.later(500, () => this.nextTurn(host)); },
  botPlay(host, col) {
    if (this.turn !== col || !this.isBot(col) || this.busy) return; const c = this.botC(col);
    const die = host.world.itemsWhere(i => i.tag && i.tag.zone === 'ludo' && i.tag.dice)[0];
    const v = this.roll(host, c, die && die.item, true);
    const opts = this.pieces(host).filter(({ item }) => item.tag.color === col).map(({ x, y, item }) => ({ item, p: this.progress(col, x, y), t: this.target(host, col, this.progress(col, x, y), v) })).filter(o => !o.t.err);
    if (!opts.length) { const again = this.extraTry(host, col, v); host.later(700, () => { this.rolls.delete(c.id); if (again) { host.later(500, () => this.botPlay(host, col)); return; } this.turnDone(host, col, v === 6); }); return; }
    const score = o => (o.t.hit ? 100 : 0) + (o.p === -1 ? 60 : 0) + (o.t.p >= 32 ? 50 : 0) + o.p;
    opts.sort((a, b) => score(b) - score(a));
    host.later(900, () => this.autoMove(host, c, opts[0].item));
  },
  onLeave(host, pid) { let ch = false; for (const c of COL) if (this.owners[c] === pid) { delete this.owners[c]; ch = true; } this.rolls.delete(pid); if (this.turn && !this.owners[this.turn]) this.nextTurn(host); else if (ch) { if (!this.turnMode()) this.turn = null; this.sync(host); } },
  applySkin(host, skinId, silent) {
    const sk = SKINS.find(s => s.id === skinId); if (!sk) return false;
    const map = sk.ids(host.games._ids);
    for (const { item } of host.world.itemsWhere(i => i.tag && i.tag.zone === 'ludo' && i.tag.color)) host.transform(item.u, map[item.tag.color]);
    host.emit({ t: 'setting', k: 'ludoSkin', v: skinId });
    for (const b of host.baseline.values()) for (const i of b) if (i.tag && i.tag.zone === 'ludo' && i.tag.color) i.id = map[i.tag.color];
    if (!silent) { host.msgAll('Ludo figures: ' + sk.name, 'green'); host.effect(...CENTER, 13); }
    return true;
  },
  progress(color, x, y) {
    if (HOUSE[color].some(([a, b]) => a === x && b === y)) return -1;
    const hi = HOME[color].findIndex(([a, b]) => a === x && b === y); if (hi >= 0) return 32 + hi;
    const ri = RING.findIndex(([a, b]) => a === x && b === y); if (ri >= 0) return (ri - START[color] + 32) % 32;
    return null;
  },
  cellOf(color, p) { if (p < 32) return RING[(p + START[color]) % 32]; return HOME[color][p - 32]; },
  pieces(host) { return host.world.itemsWhere(i => i.tag && i.tag.zone === 'ludo' && i.tag.color); },
  pieceAt(host, x, y) { const t = host.world.tile(x, y); return t ? t.find(i => i.tag && i.tag.zone === 'ludo' && i.tag.color) : null; },
  freeHouse(host, color) { return HOUSE[color].find(([x, y]) => !this.pieceAt(host, x, y)); },
  target(host, color, p, r) {
    if (p === null) return { err: 'This piece is not on a board field.' };
    if (p === -1) { if (r !== 6) return { err: 'You need a 6 to leave the house.' }; const [x, y] = this.cellOf(color, 0); const o = this.pieceAt(host, x, y); if (o && o.tag.color === color) return { err: 'Your start field is blocked.' }; return { p: 0, x, y, hit: o }; }
    const np = p + r; if (np > LAST) return { err: 'Too far – you must hit the goal exactly.' };
    for (let q = Math.max(32, p + 1); q < np; q++) { const [x, y] = this.cellOf(color, q); if (this.pieceAt(host, x, y)) return { err: 'You cannot jump over pieces in the goal.' }; }
    const [x, y] = this.cellOf(color, np); const o = this.pieceAt(host, x, y);
    if (o && o.tag.color === color) return { err: 'Your own piece is standing there.' };
    return { p: np, x, y, hit: o };
  },
  myColor(pid) { return Object.keys(this.owners).find(k => this.owners[k] === pid); },
  roll(host, c, dieItem, bot) {
    if (this.turn && !bot) {
      let col = this.myColor(c.id);
      if (!col) { col = COL.find(k => !this.owners[k]); if (!col) { host.msg(c.id, 'All colors are taken.'); return; } this.owners[col] = c.id; host.msgAll(c.name + ' plays ' + COLNAME[col] + '.', 'green'); this.sync(host); }
      if (this.turn !== col) { host.msg(c.id, "It is " + COLNAME[this.turn] + "'s turn."); return; }
      if (this.rolls.has(c.id)) { host.msg(c.id, 'You already rolled – move a piece.'); return; }
    }
    const v = 1 + Math.floor(Math.random() * 6); const ids = host.games._ids;
    if (dieItem) host.transform(dieItem.u, ids.die1 + v - 1);
    host.effect(...CENTER, 27);
    host.later(300, () => host.sayAt(c.x, c.y, c.name + ' rolled a ' + v + '.'));
    this.rolls.set(c.id, { v, t: Date.now() }); if (!bot && this.turn) { this._until = Date.now() + 60000; this.sync(host); const col = this.turn, tid = this._tid = (this._tid || 0) + 1; clearTimeout(this._tt); this._tt = host.later(60000, () => { if (this._tid !== tid || this.turn !== col || this.busy) return; host.msgAll('Ludo: ' + COLNAME[col] + ' took longer than 60 s – next player.', 'orange'); this.rolls.delete(this.owners[col]); this.nextTurn(host); }); }
    if (bot) return v;
    if (!host.world.settings.ludoAuto) return;
    const col = this.myColor(c.id);
    if (!col) { host.later(400, () => host.msg(c.id, 'Right-click one of your pieces to move it ' + v + ' fields (the first piece you move decides your color).')); return; }
    const opts = this.pieces(host).filter(({ item }) => item.tag.color === col).map(({ x, y, item }) => ({ item, t: this.target(host, col, this.progress(col, x, y), v) })).filter(o => !o.t.err);
    if (!opts.length) { const again = this.extraTry(host, col, v); host.later(400, () => { this.rolls.delete(c.id); if (again) { host.msg(c.id, 'No piece out yet – you get a second try, roll again!', 'green'); return; } host.msg(c.id, 'You cannot move with a ' + v + (v === 6 ? ' – roll again.' : ' – next player.')); this.turnDone(host, col, v === 6); }); }
    else if (opts.length === 1 && host.world.settings.ludoAutoSingle) host.later(500, () => this.autoMove(host, c, opts[0].item));
    else host.later(400, () => host.msg(c.id, 'Right-click a ' + COLNAME[col].toLowerCase() + ' piece to move ' + v + ' fields.'));
  },
  autoMove(host, c, item) {
    if (this.busy) return;
    const f = host.world.findItem(item.u); if (!f) return; const col = item.tag.color;
    const r = this.rolls.get(c.id);
    if (!r) { host.msg(c.id, 'Roll the die first (right-click the die in the middle).'); return; }
    if (Date.now() - r.t > 5 * 60 * 1000) { this.rolls.delete(c.id); host.msg(c.id, 'Your roll is too old – please roll again.'); return; }
    const owner = this.owners[col];
    if (this.turn && this.turn !== col) { host.msg(c.id, "It is " + COLNAME[this.turn] + "'s turn."); return; }
    if (owner && owner !== c.id) { const o = host.world.creatures.get(owner); host.msg(c.id, COLNAME[col] + ' belongs to ' + (o ? o.name : 'someone else') + '.', 'red'); return; }
    const p = this.progress(col, f.x, f.y); const t = this.target(host, col, p, r.v);
    if (t.err) { host.msg(c.id, t.err); return; }
    if (!owner) { for (const k of COL) if (this.owners[k] === c.id) delete this.owners[k]; this.owners[col] = c.id; host.msgAll(c.name + ' plays ' + COLNAME[col] + '.', 'green'); if (this.turnMode() && !this.turn) this.turn = col; this.sync(host); }
    this.rolls.delete(c.id); this.busy = true;
    const path = []; if (p === -1) path.push(this.cellOf(col, 0)); else for (let q = p + 1; q <= t.p; q++) path.push(this.cellOf(col, q));
    let i = 0;
    const stepFn = () => {
      if (!host.world.findItem(item.u)) { this.busy = false; return; }
      const [x, y] = path[i]; const last = i === path.length - 1;
      if (last && t.hit && host.world.findItem(t.hit.u)) { const h = this.freeHouse(host, t.hit.tag.color); if (h) { host.effect(x, y, 3); host.moveItem(t.hit.u, h[0], h[1]); host.later(200, () => host.sayAt(x, y, 'Kicked out! ' + COLNAME[t.hit.tag.color] + ' goes home.', 'red')); } }
      host.moveItem(item.u, x, y); i++;
      if (i < path.length) host.later(170, stepFn);
      else {
        this.busy = false;
        if (t.p >= 32) { host.effect(x, y, 30); const done = this.pieces(host).filter(e => e.item.tag.color === col).every(e => (this.progress(col, e.x, e.y) ?? -1) >= 32); if (done) { host.sayAt(CENTER[0], CENTER[1], COLNAME[col] + ' (' + c.name + ') wins!', 'green'); host.effect(...CENTER, 30); } }
        if (r.v === 6 && !this.isBot(col)) host.msg(c.id, 'You rolled a 6 – roll again!', 'green');
        this.turnDone(host, col, r.v === 6);
      }
    };
    stepFn();
  },
  onUse(host, c, it) {
    if (!it.tag || it.tag.zone !== 'ludo') return false;
    if (it.tag.dice) { this.roll(host, c, it); return true; }
    if (it.tag.color) {
      if (!host.world.settings.ludoAuto) { host.msg(c.id, 'Auto-move is off (/ludo auto on). Just drag the pieces.'); return true; }
      this.autoMove(host, c, it); return true;
    }
    return false;
  },
  commands: {
    ludo(host, c, args) {
      const sub = (args[0] || '').toLowerCase();
      if (sub === 'auto') { const v = (args[1] || '').toLowerCase(); const on = ['an', 'on'].includes(v) ? true : ['aus', 'off'].includes(v) ? false : !host.world.settings.ludoAuto; host.emit({ t: 'setting', k: 'ludoAuto', v: on }); host.msgAll('Ludo auto-move: ' + (on ? 'ON' : 'OFF'), 'green'); return; }
      if (sub === 'farbe' || sub === 'color') { const col = COLWORD[(args[1] || '').toLowerCase()]; if (!col) { host.msg(c.id, '/ludo color red|blue|green|yellow', 'red'); return; } if (game.owners[col] && game.owners[col] !== c.id) { host.msg(c.id, COLNAME[col] + ' is already taken.', 'red'); return; } for (const k of COL) if (game.owners[k] === c.id) delete game.owners[k]; game.seat(host, col, c.id); return; }
      if (sub === 'seat') { // /ludo seat <color> <me|bot|free|playername>
        const col = COLWORD[(args[1] || '').toLowerCase()]; if (!col) { host.msg(c.id, '/ludo seat red|blue|green|yellow me|bot|free|<player>', 'red'); return; }
        const who = args.slice(2).join(' ').trim().toLowerCase() || 'me';
        if (who === 'me') { const o = game.owners[col]; if (o && o !== c.id && !game.isBot(col) && !c.admin) { host.msg(c.id, COLNAME[col] + ' is already taken.', 'red'); return; } game.seat(host, col, c.id); return; }
        if (who === 'bot') { if (game.owners[col] && !game.isBot(col)) { if (game.owners[col] !== c.id && !c.admin) { host.msg(c.id, 'Only the player or an admin can do that.', 'red'); return; } delete game.owners[col]; } const e = game.seat(host, col, 'bot'); if (e) host.msg(c.id, e, 'red'); return; }
        if (who === 'free') { if (game.owners[col] && !game.isBot(col) && game.owners[col] !== c.id && !c.admin) { host.msg(c.id, 'Only the player or an admin can do that.', 'red'); return; } game.seat(host, col, null); return; }
        if (!c.admin) { host.msg(c.id, 'Only admins can seat other players.', 'red'); return; }
        const t = host.findPlayer(who); if (!t) { host.msg(c.id, 'Player not found.', 'red'); return; } game.seat(host, col, t.id); return;
      }
      if (sub === 'skip') { if (!game.turn) return; const o = game.owners[game.turn]; if (o !== c.id && !c.admin) { host.msg(c.id, 'Only the player whose turn it is or an admin can skip.', 'red'); return; } host.msgAll('Ludo: ' + COLNAME[game.turn] + ' was skipped.', 'orange'); game.rolls.delete(o); game.nextTurn(host); return; }
      if (sub === 'bot' || sub === 'bots') { const col = COLWORD[(args[1] || '').toLowerCase()]; if (!col) { host.msg(c.id, '/ludo bot red|blue|green|yellow (toggles a computer player)', 'red'); return; } const e = game.setBot(host, col, !game.isBot(col)); if (e) host.msg(c.id, e, 'red'); return; }
      if (sub === 'single') { const on = !host.world.settings.ludoAutoSingle; host.emit({ t: 'setting', k: 'ludoAutoSingle', v: on }); host.msgAll('Ludo: auto-move the only possible piece: ' + (on ? 'ON' : 'OFF'), 'green'); return; }
      host.msg(c.id, 'Ludo: right-click the die = roll, right-click your piece = move automatically. A 6 gets you out and lets you roll again, kick opponents out, hit the goal exactly. ' + game.help, 'blue');
    },
  },
};
export default game;
