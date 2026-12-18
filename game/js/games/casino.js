// Casino tables: Kniffel (Yahtzee), Battleship, Texas Hold'em Poker
import { put } from './common.js';
import { cardTable, frDeck, frCardEl, esc, shuffle } from './cards.js';
import { frItem } from '../custom.js';

const DIE = [5792, 5793, 5794, 5795, 5796, 5797]; // client ids, face 1..6

// =================== KNIFFEL / YAHTZEE ===================
const KCATS = [
  ['ones', 'Ones'], ['twos', 'Twos'], ['threes', 'Threes'], ['fours', 'Fours'], ['fives', 'Fives'], ['sixes', 'Sixes'],
  ['three', 'Three of a kind'], ['four', 'Four of a kind'], ['full', 'Full house (25)'], ['small', 'Small straight (30)'], ['large', 'Large straight (40)'], ['kniffel', 'Kniffel / Yahtzee (50)'], ['chance', 'Chance'],
];
export function kScore(cat, d) {
  const cnt = [0, 0, 0, 0, 0, 0, 0]; for (const v of d) cnt[v]++; const sum = d.reduce((a, b) => a + b, 0);
  const up = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'].indexOf(cat); if (up >= 0) return cnt[up + 1] * (up + 1);
  const has = n => cnt.some(c => c >= n); const run = n => { for (let s = 1; s + n - 1 <= 6; s++) { let ok = true; for (let k = s; k < s + n; k++) if (!cnt[k]) ok = false; if (ok) return true; } return false; };
  switch (cat) {
    case 'three': return has(3) ? sum : 0; case 'four': return has(4) ? sum : 0;
    case 'full': return (cnt.includes(3) && cnt.includes(2)) || cnt.includes(5) ? 25 : 0;
    case 'small': return run(4) ? 30 : 0; case 'large': return run(5) ? 40 : 0;
    case 'kniffel': return has(5) ? 50 : 0; case 'chance': return sum;
  }
  return 0;
}
export function kTotals(sheet) {
  const upper = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'].reduce((a, k) => a + (sheet[k] || 0), 0);
  const bonus = upper >= 63 ? 35 : 0; const lower = KCATS.slice(6).reduce((a, [k]) => a + (sheet[k] || 0), 0);
  return { upper, bonus, lower, total: upper + bonus + lower };
}
export const kniffel = cardTable({
  id: 'kniffel', name: 'Kniffel (Yahtzee)', aliases: ['yahtzee', 'dice'], help: 'Kniffel: roll 5 dice up to 3 times, keep the ones you want, fill your score sheet',
  emptyPile: DIE[5], deckItem: DIE[4], pileItem: () => DIE[0], min: 1, max: 6,
  onSetup(host, g) {
    const t = g.table; g.dieItems = [g.pileItem, g.deckItem, put(host.world, t[0], t[1] + 1, DIE[2], { tag: { zone: 'kniffel' }, fix: 1 }), put(host.world, t[0] + 3, t[1] + 1, DIE[3], { tag: { zone: 'kniffel' }, fix: 1 }), put(host.world, t[0] + 1, t[1], DIE[0], { tag: { zone: 'kniffel' }, fix: 1 })];
  },
  showDice(host, g, dice) { g.dieItems.forEach((it, i) => { if (host.world.findItem(it.u)) host.transform(it.u, DIE[(dice[i] || 6) - 1]); }); const t = g.table; host.effect(t[0] + 1, t[1] + 1, 27); },
  start(host, g, c) {
    const sheets = {}; for (const p of g.seats) sheets[p] = {};
    g.st = { running: true, order: [...g.seats], turn: 0, dice: [1, 2, 3, 4, 5], held: [false, false, false, false, false], rolls: 0, sheets, log: [] };
    g.log(c.name + ' starts a game of Kniffel.');
  },
  action(host, g, c, m) {
    const st = g.st; if (st.order[st.turn] !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    if (m.a === 'roll') {
      if (st.rolls >= 3) { host.msg(c.id, 'You already rolled 3 times – choose a field on your sheet.'); return; }
      if (st.rolls === 0) st.held = [false, false, false, false, false];
      st.dice = st.dice.map((v, i) => st.held[i] ? v : 1 + Math.floor(Math.random() * 6)); st.rolls++;
      kniffel.showDice(host, g, st.dice); host.sayAt(c.x, c.y, c.name + ' rolls: ' + st.dice.join(' '), 'orange');
      if (kScore('kniffel', st.dice) && st.rolls) host.sayAt(c.x, c.y, 'KNIFFEL!', 'red');
      return;
    }
    if (m.a === 'hold') { const i = m.i | 0; if (st.rolls === 0 || st.rolls >= 3 || i < 0 || i > 4) return; st.held[i] = !st.held[i]; return; }
    if (m.a === 'score') {
      if (st.rolls === 0) { host.msg(c.id, 'Roll the dice first.'); return; }
      const cat = String(m.cat); if (!KCATS.some(k => k[0] === cat)) return; const sh = st.sheets[c.id]; if (sh[cat] !== undefined) { host.msg(c.id, 'This field is already filled.'); return; }
      sh[cat] = kScore(cat, st.dice); g.log(c.name + ': ' + KCATS.find(k => k[0] === cat)[1] + ' = ' + sh[cat]);
      kniffel.nextTurn(host, g);
    }
  },
  nextTurn(host, g) {
    const st = g.st; st.rolls = 0; st.held = [false, false, false, false, false];
    if (st.order.every(p => Object.keys(st.sheets[p]).length >= KCATS.length)) { kniffel.finish(host, g); return; }
    let k = 0; do { st.turn = (st.turn + 1) % st.order.length; k++; } while (Object.keys(st.sheets[st.order[st.turn]]).length >= KCATS.length && k <= st.order.length);
  },
  finish(host, g) {
    const st = g.st; st.running = false;
    const res = st.order.map(p => ({ p, n: g.pname(host, p), t: kTotals(st.sheets[p]).total })).sort((a, b) => b.t - a.t);
    st.note = res[0].n + ' wins with ' + res[0].t + ' points!'; host.msgAll('Kniffel: ' + res.map(r => r.n + ' ' + r.t).join(', ') + ' – ' + res[0].n + ' wins!', 'green');
    const w = host.world.creatures.get(res[0].p); if (w) host.effect(w.x, w.y, 30);
  },
  onPlayerLeft(host, g, pid) { const st = g.st; const cur = st.order[st.turn]; st.order = st.order.filter(p => p !== pid); if (!st.order.length) { st.running = false; return; } if (cur === pid) { st.turn = st.turn % st.order.length; st.rolls = 0; } else st.turn = Math.max(0, st.order.indexOf(cur)); },
  view(host, g, pid) {
    const st = g.st; if (!st) return {};
    return { turn: st.running ? st.order[st.turn] : null, dice: st.dice, held: st.held, rolls: st.rolls, cats: KCATS, sheets: st.order.map(p => ({ id: p, name: g.pname(host, p), sheet: st.sheets[p], tot: kTotals(st.sheets[p]) })) };
  },
  render(area, op, api) {
    if (!op.dice) return;
    const my = op.running && op.turn === op.me;
    const row = document.createElement('div'); row.className = 'kdice';
    op.dice.forEach((v, i) => { const d = document.createElement('div'); d.className = 'kdie' + (op.held[i] ? ' held' : '') + (my && op.rolls > 0 && op.rolls < 3 ? ' can' : ''); d.textContent = '⚀⚁⚂⚃⚄⚅'[v - 1]; d.title = op.held[i] ? 'kept – click to roll it again' : 'click to keep'; if (my && op.rolls > 0 && op.rolls < 3) d.onclick = () => api.send({ r: 'game', g: 'kniffel', a: 'hold', i }); row.appendChild(d); });
    const info = document.createElement('span'); info.className = 'hint'; info.textContent = op.running ? ' Roll ' + op.rolls + '/3' : ''; row.appendChild(info);
    area.appendChild(row);
    const tb = document.createElement('table'); tb.className = 'ksheet';
    tb.innerHTML = '<tr><th></th>' + op.sheets.map(s => `<th class="${s.id === op.turn ? 'turn' : ''}">${esc(s.name)}</th>`).join('') + '</tr>';
    const addRow = (label, cells, cls) => { const tr = document.createElement('tr'); if (cls) tr.className = cls; tr.innerHTML = '<td>' + label + '</td>'; cells.forEach(c => tr.appendChild(c)); tb.appendChild(tr); };
    op.cats.forEach(([k, label], ci) => {
      const cells = op.sheets.map(s => {
        const td = document.createElement('td'); const v = s.sheet[k];
        if (v !== undefined) td.textContent = v;
        else if (my && s.id === op.me && op.rolls > 0) { td.textContent = kScore(k, op.dice); td.className = 'kpot'; td.title = 'Write ' + td.textContent + ' here'; td.onclick = () => api.confirm('Write ' + td.textContent + ' points into "' + label + '"?').then(ok => ok && api.send({ r: 'game', g: 'kniffel', a: 'score', cat: k })); }
        return td;
      });
      addRow(label, cells, ci === 5 ? 'ksep' : '');
      if (ci === 5) addRow('Bonus (63+ → 35)', op.sheets.map(s => { const td = document.createElement('td'); td.textContent = s.tot.bonus ? 35 : (s.tot.upper + '/63'); return td; }), 'ksum');
    });
    addRow('<b>Total</b>', op.sheets.map(s => { const td = document.createElement('td'); td.innerHTML = '<b>' + s.tot.total + '</b>'; return td; }), 'ksum');
    area.appendChild(tb);
  },
  buttons(op, mk) { const my = op.turn === op.me; mk('Roll dice', 'roll', !my || op.rolls >= 3); },
});

// =================== BATTLESHIP ===================
const SHIPS = [5, 4, 3, 3, 2]; const BN = 10;
function shipCells(s) { const c = []; for (let k = 0; k < s.len; k++) c.push([s.x + (s.h ? k : 0), s.y + (s.h ? 0 : k)]); return c; }
function canPlace(ships, s) {
  const cells = shipCells(s); if (cells.some(([x, y]) => x < 0 || y < 0 || x >= BN || y >= BN)) return false;
  for (const o of ships) for (const [ox, oy] of shipCells(o)) for (const [x, y] of cells) if (Math.abs(ox - x) <= 1 && Math.abs(oy - y) <= 1) return false;
  return true;
}
export function randomFleet() {
  for (let tries = 0; tries < 200; tries++) {
    const ships = []; let ok = true;
    for (const len of SHIPS) { let placed = false; for (let k = 0; k < 300 && !placed; k++) { const s = { len, h: Math.random() < 0.5, x: Math.floor(Math.random() * BN), y: Math.floor(Math.random() * BN) }; if (canPlace(ships, s)) { ships.push(s); placed = true; } } if (!placed) { ok = false; break; } }
    if (ok) return ships;
  }
  return null;
}
export const battleship = cardTable({
  id: 'battleship', name: 'Battleship', aliases: ['schiffe', 'schiffeversenken', 'ships'], help: 'Battleship: place your fleet, then shoot at the enemy grid – a hit means shoot again',
  emptyPile: 100660, deckItem: 100660, pileItem: () => 100660, min: 2, max: 2,
  start(host, g, c) {
    const [a, b] = g.seats; g.st = { running: true, order: [a, b], phase: 'place', turn: 0, fleets: { [a]: [], [b]: [] }, ready: {}, shots: { [a]: {}, [b]: {} }, log: [] };
    g.st.note = 'Place your ships: click a cell on your grid (Rotate switches direction) or press "Random fleet".'; g.log(c.name + ' starts Battleship.');
  },
  action(host, g, c, m) {
    const st = g.st; const me = c.id; const enemy = st.order.find(p => p !== me);
    if (st.phase === 'place') {
      if (st.ready[me] && m.a !== 'unready') return;
      const fl = st.fleets[me];
      if (m.a === 'place') { if (fl.length >= SHIPS.length) return; const s = { len: SHIPS[fl.length], h: !!m.h, x: m.x | 0, y: m.y | 0 }; if (!canPlace(fl, s)) { host.msg(me, 'The ship does not fit there (ships must not touch).'); return; } fl.push(s); return; }
      if (m.a === 'undo') { fl.pop(); return; }
      if (m.a === 'random') { st.fleets[me] = randomFleet(); return; }
      if (m.a === 'ready') {
        if (fl.length < SHIPS.length) { host.msg(me, 'Place all ships first.'); return; }
        st.ready[me] = true; g.log(c.name + ' is ready.');
        if (st.order.every(p => st.ready[p])) { st.phase = 'fire'; st.turn = Math.floor(Math.random() * 2); st.note = ''; g.log('All ships placed – ' + g.pname(host, st.order[st.turn]) + ' shoots first!'); }
        return;
      }
      if (m.a === 'unready') { if (st.phase === 'place') st.ready[me] = false; return; }
      return;
    }
    if (m.a !== 'fire') return;
    if (st.order[st.turn] !== me) { host.msg(me, 'It is not your turn.'); return; }
    const x = m.x | 0, y = m.y | 0; if (x < 0 || y < 0 || x >= BN || y >= BN) return; const key = x + ',' + y; const sh = st.shots[me]; if (sh[key]) return;
    const ship = st.fleets[enemy].find(s => shipCells(s).some(([a, b]) => a === x && b === y));
    const col = 'ABCDEFGHIJ'[x] + (y + 1);
    if (!ship) { sh[key] = 'm'; st.turn = 1 - st.turn; g.log(c.name + ': ' + col + ' – miss.'); host.effect(...g.spawn, 2); return; }
    sh[key] = 'h'; const sunk = shipCells(ship).every(([a, b]) => sh[a + ',' + b]);
    if (sunk) { for (const [a, b] of shipCells(ship)) sh[a + ',' + b] = 's'; g.log(c.name + ': ' + col + ' – ship sunk! (' + ship.len + ')'); host.sayAt(c.x, c.y, 'Ship sunk!', 'red'); }
    else g.log(c.name + ': ' + col + ' – hit! Shoot again.');
    host.effect(g.table[0] + 1, g.table[1] + 1, 7);
    if (st.fleets[enemy].every(s => shipCells(s).every(([a, b]) => sh[a + ',' + b]))) { st.running = false; st.phase = 'over'; st.winner = me; st.note = c.name + ' sank the whole fleet and wins!'; host.msgAll('Battleship: ' + c.name + ' wins!', 'green'); host.effect(c.x, c.y, 30); }
  },
  onPlayerLeft(host, g, pid) { const st = g.st; st.running = false; st.phase = 'over'; st.note = g.pname(host, pid) + ' left – game over.'; },
  view(host, g, pid) {
    const st = g.st; if (!st) return {};
    const meIn = st.order.includes(pid); const me = meIn ? pid : st.order[0]; const enemy = st.order.find(p => p !== me);
    const reveal = st.phase === 'over';
    return { phase: st.phase, turn: st.phase === 'fire' ? st.order[st.turn] : null, player: meIn, myName: g.pname(host, me), enemyName: g.pname(host, enemy),
      myFleet: meIn || reveal ? st.fleets[me] : [], enemyShotsOnMe: st.shots[enemy] || {}, myShots: st.shots[me] || {}, enemyFleet: reveal ? st.fleets[enemy] : st.fleets[enemy].filter(s => shipCells(s).every(([a, b]) => (st.shots[me] || {})[a + ',' + b])),
      placed: (st.fleets[me] || []).length, nextLen: SHIPS[(st.fleets[me] || []).length] || 0, ready: !!st.ready[me], enemyReady: !!st.ready[enemy] };
  },
  render(area, op, api) {
    if (!op.phase) return;
    const wrap = document.createElement('div'); wrap.className = 'bsw';
    const grid = (title, fleet, shots, clickable, onclick, hover) => {
      const box = document.createElement('div'); box.className = 'bsbox'; box.innerHTML = '<div class="hint"><b>' + title + '</b></div>';
      const tb = document.createElement('div'); tb.className = 'bsgrid';
      const occ = {}; for (const s of fleet) shipCells(s).forEach(([x, y]) => occ[x + ',' + y] = s);
      tb.appendChild(document.createElement('span')); for (let x = 0; x < BN; x++) { const h = document.createElement('span'); h.className = 'bslab'; h.textContent = 'ABCDEFGHIJ'[x]; tb.appendChild(h); }
      for (let y = 0; y < BN; y++) {
        const l = document.createElement('span'); l.className = 'bslab'; l.textContent = y + 1; tb.appendChild(l);
        for (let x = 0; x < BN; x++) {
          const k = x + ',' + y; const d = document.createElement('span'); d.className = 'bscell' + (occ[k] ? ' ship' : '');
          const s = shots[k]; if (s === 'm') d.classList.add('miss'); if (s === 'h') d.classList.add('hit'); if (s === 's') d.classList.add('sunk');
          if (clickable && !s) { d.classList.add('can'); d.onclick = () => onclick(x, y); if (hover) d.onmouseenter = () => hover(x, y, tb); }
          d.dataset.x = x; d.dataset.y = y; tb.appendChild(d);
        }
      }
      box.appendChild(tb); return box;
    };
    const placing = op.phase === 'place' && op.player && !op.ready && op.placed < 5;
    const st = api.win.body._bs = api.win.body._bs || { h: true };
    const hover = (x, y, tb) => { tb.querySelectorAll('.prev').forEach(e => e.classList.remove('prev')); for (let k = 0; k < op.nextLen; k++) { const e = tb.querySelector(`[data-x="${x + (st.h ? k : 0)}"][data-y="${y + (st.h ? 0 : k)}"]`); if (e) e.classList.add('prev'); } };
    wrap.appendChild(grid('Your fleet' + (op.player ? '' : ' (' + esc(op.myName) + ')'), op.myFleet, op.enemyShotsOnMe, placing, (x, y) => api.send({ r: 'game', g: 'battleship', a: 'place', x, y, h: st.h }), hover));
    if (op.phase !== 'place') wrap.appendChild(grid('Enemy waters (' + esc(op.enemyName) + ')', op.enemyFleet, op.myShots, op.phase === 'fire' && op.turn === op.me, (x, y) => api.send({ r: 'game', g: 'battleship', a: 'fire', x, y })));
    area.appendChild(wrap);
    if (op.phase === 'place' && op.player) {
      const r = document.createElement('div'); r.className = 'btnrow';
      const b = (t, fn, dis) => { const x = document.createElement('button'); x.textContent = t; x.disabled = !!dis; x.onclick = fn; r.appendChild(x); };
      if (!op.ready) {
        b('Rotate (' + (st.h ? 'horizontal' : 'vertical') + ')', () => { st.h = !st.h; api.client.ui.onGameState(api.win.body._last); });
        b('Random fleet', () => api.send({ r: 'game', g: 'battleship', a: 'random' })); b('Undo', () => api.send({ r: 'game', g: 'battleship', a: 'undo' }), !op.placed);
        b('Ready!', () => api.send({ r: 'game', g: 'battleship', a: 'ready' }), op.placed < 5);
      } else b('Not ready', () => api.send({ r: 'game', g: 'battleship', a: 'unready' }));
      const hint = document.createElement('span'); hint.className = 'hint'; hint.textContent = op.placed < 5 ? ' Next ship: ' + op.nextLen + ' fields' : (op.ready ? (op.enemyReady ? '' : ' Waiting for ' + op.enemyName + '…') : ' Fleet complete – press Ready.'); r.appendChild(hint);
      area.appendChild(r);
    }
    api.win.body._last = op;
  },
});

// =================== TEXAS HOLD'EM POKER ===================
const RV = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
const HAND_NAMES = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
function eval5(cs) {
  const v = cs.map(c => RV[c.r]).sort((a, b) => b - a); const fl = cs.every(c => c.s === cs[0].s);
  const uniq = [...new Set(v)]; let st = 0;
  if (uniq.length === 5) { if (v[0] - v[4] === 4) st = v[0]; else if (v[0] === 14 && v[1] === 5 && v[4] === 2) st = 5; }
  const cnt = {}; for (const x of v) cnt[x] = (cnt[x] || 0) + 1;
  const groups = Object.entries(cnt).map(([x, n]) => [n, +x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]); const ord = groups.map(g => g[1]);
  if (st && fl) return [8, st]; if (groups[0][0] === 4) return [7, ...ord]; if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...ord];
  if (fl) return [5, ...v]; if (st) return [4, st]; if (groups[0][0] === 3) return [3, ...ord]; if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...ord]; if (groups[0][0] === 2) return [1, ...ord];
  return [0, ...v];
}
export function cmpRank(a, b) { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; }
export function bestHand(cards) { let best = null; const n = cards.length; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) { const r = eval5([cards[a], cards[b], cards[c], cards[d], cards[e]]); if (!best || cmpRank(r, best) > 0) best = r; } return best; }
// side pots: contrib {pid: amount}, live = pids still in hand → [{amount, eligible:[pids]}]
export function sidePots(contrib, live) {
  const levels = [...new Set(Object.values(contrib).filter(v => v > 0))].sort((a, b) => a - b); const pots = []; let prev = 0;
  for (const L of levels) {
    let amount = 0; for (const p of Object.keys(contrib)) amount += Math.max(0, Math.min(contrib[p], L) - prev);
    const eligible = live.filter(p => contrib[p] >= L); if (amount > 0) { if (eligible.length) pots.push({ amount, eligible }); else if (pots.length) pots[pots.length - 1].amount += amount; }
    prev = L;
  }
  return pots;
}
const SB = 10, BB = 20, BUYIN = 1000;
export const poker = cardTable({
  id: 'poker', name: 'Poker (Texas Hold\'em)', aliases: ['holdem', 'texas'], help: 'Poker: Texas Hold\'em, blinds 10/20, everybody starts with 1000 chips',
  emptyPile: 100660, deckItem: 100660, pileItem: card => frItem(card), min: 2, max: 8,
  onSeat(host, g, c) { g.chips = g.chips || {}; if (!g.chips[c.name]) g.chips[c.name] = BUYIN; },
  start(host, g, c) {
    g.chips = g.chips || {}; const nm = p => g.pname(host, p);
    for (const p of g.seats) if (!g.chips[nm(p)] || g.chips[nm(p)] <= 0) { g.chips[nm(p)] = BUYIN; g.log(nm(p) + ' buys in for ' + BUYIN + '.'); }
    const order = [...g.seats]; g.button = ((g.button ?? -1) + 1) % order.length;
    const st = g.st = { running: true, order, deck: frDeck(false), hole: {}, board: [], contrib: {}, bet: {}, folded: new Set(), allin: new Set(), street: 0, log: g.st ? g.st.log : [], acted: new Set(), cur: 0, show: null };
    for (const p of order) { st.hole[p] = [st.deck.shift(), st.deck.shift()]; st.contrib[p] = 0; st.bet[p] = 0; }
    const heads = order.length === 2; const sbI = heads ? g.button : (g.button + 1) % order.length; const bbI = (sbI + 1) % order.length;
    poker.put(g, host, order[sbI], SB); poker.put(g, host, order[bbI], BB); st.curBet = BB; st.minRaise = BB;
    st.cur = (bbI + 1) % order.length; poker.skipToActive(g); g.setPile(host, null);
    g.log('New hand – ' + nm(order[g.button]) + ' has the dealer button. Blinds ' + SB + '/' + BB + '.');
    if (poker.bettingDone(g)) poker.nextStreet(host, g);
  },
  put(g, host, p, amt) { const n = g.pname(host, p); const a = Math.min(amt, g.chips[n]); g.chips[n] -= a; g.st.bet[p] += a; g.st.contrib[p] += a; if (g.chips[n] === 0) g.st.allin.add(p); return a; },
  canAct(g, p) { return !g.st.folded.has(p) && !g.st.allin.has(p); },
  skipToActive(g) { const st = g.st; for (let k = 0; k < st.order.length && !poker.canAct(g, st.order[st.cur]); k++) st.cur = (st.cur + 1) % st.order.length; },
  live(g) { return g.st.order.filter(p => !g.st.folded.has(p)); },
  bettingDone(g) { const st = g.st; const act = st.order.filter(p => poker.canAct(g, p)); if (poker.live(g).length <= 1) return true; if (act.length === 0) return true; if (act.length === 1 && st.bet[act[0]] >= st.curBet) return true; return act.every(p => st.acted.has(p) && st.bet[p] === st.curBet); },
  action(host, g, c, m) {
    const st = g.st; const p = c.id; const n = c.name; if (st.order[st.cur] !== p) { host.msg(p, 'It is not your turn.'); return; }
    const toCall = st.curBet - st.bet[p];
    if (m.a === 'fold') { st.folded.add(p); g.log(n + ' folds.'); }
    else if (m.a === 'check') { if (toCall > 0) { host.msg(p, 'You cannot check – call ' + toCall + ' or fold.'); return; } g.log(n + ' checks.'); }
    else if (m.a === 'call') { if (toCall <= 0) { g.log(n + ' checks.'); } else { const a = poker.put(g, host, p, toCall); g.log(n + ' calls ' + a + (st.allin.has(p) ? ' (all-in)' : '') + '.'); } }
    else if (m.a === 'raise' || m.a === 'allin') {
      const stack = g.chips[n]; let to = m.a === 'allin' ? st.bet[p] + stack : Math.floor(+m.to || 0);
      const maxTo = st.bet[p] + stack; if (to > maxTo) to = maxTo;
      if (to <= st.curBet) { if (m.a === 'allin') { const a = poker.put(g, host, p, stack); g.log(n + ' goes all-in with ' + a + '.'); } else { host.msg(p, 'Raise to at least ' + (st.curBet + st.minRaise) + '.'); return; } }
      else {
        const inc = to - st.curBet; if (inc < st.minRaise && to < maxTo) { host.msg(p, 'Minimum raise: to ' + (st.curBet + st.minRaise) + '.'); return; }
        poker.put(g, host, p, to - st.bet[p]); if (inc >= st.minRaise) st.minRaise = inc; st.curBet = to; st.acted = new Set();
        g.log(n + (st.allin.has(p) ? ' goes all-in to ' : ' raises to ') + to + '.'); host.sayAt(c.x, c.y, st.allin.has(p) ? 'All-in!' : 'Raise ' + to, 'orange');
      }
    } else return;
    st.acted.add(p);
    if (poker.live(g).length === 1) { poker.showdown(host, g); return; }
    if (poker.bettingDone(g)) { poker.nextStreet(host, g); return; }
    st.cur = (st.cur + 1) % st.order.length; poker.skipToActive(g);
  },
  nextStreet(host, g) {
    const st = g.st;
    while (true) {
      if (poker.live(g).length <= 1 || st.street >= 3) { poker.showdown(host, g); return; }
      st.street++; for (const p of st.order) st.bet[p] = 0; st.curBet = 0; st.minRaise = BB; st.acted = new Set();
      st.deck.shift(); const k = st.street === 1 ? 3 : 1; for (let i = 0; i < k; i++) st.board.push(st.deck.shift());
      g.setPile(host, st.board[st.board.length - 1]); g.log(['', 'Flop', 'Turn', 'River'][st.street] + ': ' + st.board.map(c => c.r + c.s).join(' '));
      st.cur = (g.button + 1) % st.order.length; poker.skipToActive(g);
      if (st.order.filter(p => poker.canAct(g, p)).length >= 2) return;
    }
  },
  showdown(host, g) {
    const st = g.st; const live = poker.live(g); const res = {};
    while (live.length > 1 && st.board.length < 5) st.board.push(st.deck.shift());
    const ranks = {}; if (live.length > 1) for (const p of live) ranks[p] = bestHand([...st.hole[p], ...st.board]);
    const pots = sidePots(st.contrib, live); const won = {};
    for (const pot of pots) {
      let winners = pot.eligible; if (winners.length > 1) { let best = null; for (const p of winners) if (!best || cmpRank(ranks[p], best) > 0) best = ranks[p]; winners = winners.filter(p => cmpRank(ranks[p], best) === 0); }
      const share = Math.floor(pot.amount / winners.length); let rest = pot.amount - share * winners.length;
      for (const p of winners) { const a = share + (rest-- > 0 ? 1 : 0); won[p] = (won[p] || 0) + a; g.chips[g.pname(host, p)] += a; }
    }
    for (const p of st.order) res[p] = won[p] ? 'wins ' + won[p] : (st.folded.has(p) ? 'folded' : '');
    st.show = live.length > 1 ? Object.fromEntries(live.map(p => [p, HAND_NAMES[ranks[p][0]]])) : {};
    st.results = res; st.running = false; if (st.board.length) g.setPile(host, st.board[st.board.length - 1]);
    const ws = Object.keys(won).map(Number); const txt = ws.map(p => g.pname(host, p) + ' wins ' + won[p] + (st.show[p] ? ' (' + st.show[p] + ')' : '')).join(', ');
    st.note = txt + '. Press "Start round" for the next hand.'; g.log(txt);
    for (const p of ws) { const cc = host.world.creatures.get(p); if (cc) host.effect(cc.x, cc.y, 28); }
  },
  onPlayerLeft(host, g, pid) {
    const st = g.st; if (!st.order.includes(pid)) return; const wasCur = st.order[st.cur] === pid; st.folded.add(pid);
    if (poker.live(g).length <= 1) { poker.showdown(host, g); return; }
    if (wasCur) { if (poker.bettingDone(g)) poker.nextStreet(host, g); else { st.cur = (st.cur + 1) % st.order.length; poker.skipToActive(g); } }
  },
  view(host, g, pid) {
    const chips = g.chips || {}; const st = g.st;
    const players = g.seats.map(p => ({ id: p, name: g.pname(host, p), extra: (chips[g.pname(host, p)] ?? BUYIN) + ' chips' }));
    if (!st) return { players };
    const reveal = !st.running && st.show;
    return { players, turn: st.running ? st.order[st.cur] : null, board: st.board, pot: Object.values(st.contrib).reduce((a, b) => a + b, 0), curBet: st.curBet, minRaise: st.minRaise, myBet: st.bet[pid] || 0, myChips: chips[g.pname(host, pid)] ?? 0,
      seatsInfo: st.order.map((p, i) => ({ id: p, name: g.pname(host, p), chips: chips[g.pname(host, p)] ?? 0, bet: st.bet[p], btn: i === g.button, folded: st.folded.has(p), allin: st.allin.has(p), hole: p === pid ? st.hole[p] : (reveal && st.show[p] ? st.hole[p] : null), res: st.results ? st.results[p] : '', hand: reveal && st.show[p] ? st.show[p] : '' })) };
  },
  render(area, op, api) {
    if (!op.seatsInfo) return;
    const mid = document.createElement('div'); mid.className = 'pkboard';
    mid.innerHTML = '<div class="hint">Pot: <b class="gold">' + op.pot + '</b></div>'; const row = document.createElement('div'); row.className = 'chand';
    for (let i = 0; i < 5; i++) row.appendChild(op.board[i] ? frCardEl(op.board[i]) : Object.assign(document.createElement('div'), { className: 'frcard slot' }));
    mid.appendChild(row); area.appendChild(mid);
    const seats = document.createElement('div'); seats.className = 'pkseats';
    for (const s of op.seatsInfo) {
      const d = document.createElement('div'); d.className = 'pkseat' + (s.id === op.turn ? ' turnhand' : '') + (s.folded ? ' out' : '');
      d.innerHTML = '<div class="hint"><b>' + esc(s.name) + '</b>' + (s.btn ? ' <span class="pkbtn">D</span>' : '') + '<br>' + s.chips + ' chips' + (s.bet ? ' · bet ' + s.bet : '') + (s.allin ? ' · <b>ALL-IN</b>' : '') + (s.folded ? ' · folded' : '') + (s.res ? '<br><b class="gold">' + esc(s.res) + '</b>' : '') + (s.hand ? '<br><i>' + esc(s.hand) + '</i>' : '') + '</div>';
      const h = document.createElement('div'); h.className = 'chand small'; (s.hole || [null, null]).forEach(c => h.appendChild(frCardEl(c, true))); if (s.folded && !s.hole) h.style.opacity = 0.3; d.appendChild(h); seats.appendChild(d);
    }
    area.appendChild(seats);
    if (op.running && op.turn === op.me) {
      const r = document.createElement('div'); r.className = 'btnrow pkact'; const toCall = op.curBet - op.myBet; const maxTo = op.myBet + op.myChips; const minTo = Math.min(maxTo, op.curBet + op.minRaise);
      const b = (t, a, extra) => { const x = document.createElement('button'); x.textContent = t; x.onclick = () => api.send({ r: 'game', g: 'poker', a, ...(extra || {}) }); r.appendChild(x); return x; };
      b('Fold', 'fold'); if (toCall > 0) b('Call ' + Math.min(toCall, op.myChips), 'call'); else b('Check', 'check');
      if (maxTo > op.curBet) {
        const inp = document.createElement('input'); inp.type = 'number'; inp.min = minTo; inp.max = maxTo; inp.step = 10; inp.value = minTo; inp.className = 'pkin'; r.appendChild(inp);
        inp.addEventListener('keydown', e => e.stopPropagation());
        const rb = document.createElement('button'); rb.textContent = op.curBet ? 'Raise to' : 'Bet'; rb.onclick = () => api.send({ r: 'game', g: 'poker', a: 'raise', to: +inp.value }); r.insertBefore(rb, inp);
        const pot = document.createElement('button'); pot.textContent = 'Pot'; pot.onclick = () => { inp.value = Math.max(minTo, Math.min(maxTo, op.curBet + op.pot + toCall)); }; r.appendChild(pot);
        b('All-in (' + op.myChips + ')', 'allin');
      }
      area.appendChild(r);
    }
  },
});
poker.keepOnMapChange = true; poker.saveState = () => ({ chips: poker.chips || {} }); poker.loadState = (host, s) => { poker.chips = (s && s.chips) || {}; };

export default [kniffel, battleship, poker];
