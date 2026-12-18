// More card tables in the casino: Skip-Bo and Phase 10
import { cardTable, esc, shuffle } from './cards.js';

const mkEl = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html !== undefined) d.innerHTML = html; return d; };
function dragSrc(el, data, on) { if (!on) return; el.draggable = true; el.classList.add('can'); el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', JSON.stringify(data)); }); }
function dropOn(el, fn, on) { if (!on) return; el.classList.add('dropzone'); el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); }); el.addEventListener('dragleave', () => el.classList.remove('over')); el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('over'); try { fn(JSON.parse(e.dataTransfer.getData('text/plain'))); } catch (x) { } }); }

// =================== SKIP-BO ===================
const SB = 'SB';
function sbDeck() { const d = []; let id = 0; for (let k = 0; k < 12; k++) for (let v = 1; v <= 12; v++) d.push({ id: id++, v }); for (let k = 0; k < 18; k++) d.push({ id: id++, v: SB }); return shuffle(d); }
function sbCardEl(card, small) {
  const d = mkEl('sbcard' + (small ? ' small' : '')); if (!card) { d.classList.add('empty'); return d; }
  if (card.back) { d.classList.add('back'); return d; }
  const v = card.v; d.classList.add(v === SB ? 'wild' : v <= 4 ? 'c1' : v <= 8 ? 'c2' : 'c3'); d.innerHTML = `<span>${v === SB ? 'SKIP<br>BO' : v}</span>`; return d;
}
export const skipbo = cardTable({
  id: 'skipbo', name: 'Skip-Bo', aliases: ['skip-bo'], help: 'Skip-Bo: build the 4 piles in the middle from 1 to 12. Play from your hand, your stock pile and your 4 discard piles. Empty your stock pile first to win. End your turn by discarding a hand card.',
  emptyPile: 100660, deckItem: 100660, pileItem: () => 100660, min: 2, max: 6,
  turnOf(g) { return g.st.order[g.st.turn]; },
  start(host, g, c) {
    const deck = sbDeck(); const n = g.seats.length <= 4 ? 30 : 20; const stock = {}, hand = {}, disc = {};
    for (const p of g.seats) { stock[p] = deck.splice(0, n); hand[p] = []; disc[p] = [[], [], [], []]; }
    g.st = { running: true, order: [...g.seats], turn: 0, deck, build: [[], [], [], []], stock, hand, disc, log: [] };
    skipbo.refill(g, g.st.order[0]); g.log(c.name + ' deals Skip-Bo (' + n + ' cards per stock pile).');
  },
  draw(g) { const st = g.st; if (!st.deck.length) { /* reshuffle finished piles */ st.deck = shuffle(st.used || []); st.used = []; } return st.deck.shift(); },
  refill(g, p) { const h = g.st.hand[p]; while (h.length < 5) { const k = skipbo.draw(g); if (!k) break; h.push(k); } },
  next(host, g) { const st = g.st; st.turn = (st.turn + 1) % st.order.length; skipbo.refill(g, st.order[st.turn]); },
  action(host, g, c, m) {
    const st = g.st; if (st.order[st.turn] !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    const p = c.id; const hand = st.hand[p];
    if (m.a === 'play') {
      const to = m.to | 0; if (to < 0 || to > 3) return; const pile = st.build[to]; const need = pile.length + 1;
      let card, take;
      if (m.from === 'hand') { const i = hand.findIndex(k => k.id === m.card); if (i < 0) return; card = hand[i]; take = () => hand.splice(i, 1); }
      else if (m.from === 'stock') { card = st.stock[p][0]; take = () => st.stock[p].shift(); }
      else if (m.from === 'disc') { const d = st.disc[p][m.i | 0]; if (!d) return; card = d[d.length - 1]; take = () => d.pop(); }
      if (!card) return;
      if (card.v !== SB && card.v !== need) { host.msg(p, 'This pile needs a ' + need + '.'); return; }
      take(); pile.push(card);
      g.log(c.name + ' plays ' + (card.v === SB ? 'Skip-Bo as ' + need : need) + (m.from === 'stock' ? ' from the stock pile' : '') + '.');
      if (pile.length >= 12) { st.used = (st.used || []).concat(pile); st.build[to] = []; g.log('A pile is complete (1–12) and was removed.'); }
      if (m.from === 'stock' && !st.stock[p].length) { st.running = false; st.note = c.name + ' emptied the stock pile and wins Skip-Bo!'; host.msgAll('Skip-Bo: ' + c.name + ' wins!', 'green'); host.effect(c.x, c.y, 30); return; }
      if (!hand.length) { skipbo.refill(g, p); g.log(c.name + ' played all hand cards and draws 5 new ones.'); }
      return;
    }
    if (m.a === 'discard') {
      const i = hand.findIndex(k => k.id === m.card); const to = m.to | 0; if (i < 0 || to < 0 || to > 3) return;
      st.disc[p][to].push(hand.splice(i, 1)[0]); g.log(c.name + ' discards and ends the turn.'); skipbo.next(host, g);
    }
  },
  onPlayerLeft(host, g, pid) { const st = g.st; const cur = st.order[st.turn]; st.order = st.order.filter(x => x !== pid); if (st.order.length < 2) { st.running = false; st.note = 'Not enough players.'; return; } st.turn = Math.max(0, st.order.indexOf(cur)); if (cur === pid) { st.turn %= st.order.length; skipbo.refill(g, st.order[st.turn]); } },
  view(host, g, pid) {
    const st = g.st; if (!st) return {};
    return { turn: st.running ? st.order[st.turn] : null, build: st.build.map(b => b.length ? { v: b[b.length - 1].v === SB ? b.length : b[b.length - 1].v, wild: b[b.length - 1].v === SB } : null), deck: st.deck.length,
      me: pid, hand: st.hand[pid] || [], stockTop: st.stock[pid] ? st.stock[pid][0] : null, stockN: st.stock[pid] ? st.stock[pid].length : 0, disc: st.disc[pid] ? st.disc[pid].map(d => d[d.length - 1] || null) : null,
      others: st.order.filter(p => p !== pid).map(p => ({ id: p, name: g.pname(host, p), stockTop: st.stock[p][0] || null, stockN: st.stock[p].length, disc: st.disc[p].map(d => d[d.length - 1] || null), hand: st.hand[p].length })),
      players: g.seats.map(p => ({ id: p, name: g.pname(host, p), extra: st.stock[p] ? st.stock[p].length + ' left' : '' })) };
  },
  render(area, op, api) {
    if (!op.build) return; const my = op.running && op.turn === op.me; const send = m => api.send({ r: 'game', g: 'skipbo', ...m });
    const mid = mkEl('sbmid'); const dk = sbCardEl({ back: 1 }); dk.title = op.deck + ' cards'; mid.appendChild(dk);
    op.build.forEach((b, i) => { const el = sbCardEl(b ? { v: b.wild ? SB : b.v } : null); if (b && b.wild) el.innerHTML = `<span>${b.v}</span>`; el.title = 'Needs ' + ((b ? b.v : 0) + 1); dropOn(el, d => send({ a: 'play', ...d, to: i }), my); mid.appendChild(el); });
    area.appendChild(mid);
    for (const o of op.others || []) {
      const r = mkEl('sbrow'); r.appendChild(mkEl('hint sbname', esc(o.name) + '<br>stock ' + o.stockN + ' · hand ' + o.hand));
      r.appendChild(sbCardEl(o.stockTop, true)); o.disc.forEach(d => r.appendChild(sbCardEl(d, true))); area.appendChild(r);
    }
    if (op.stockN !== undefined && op.disc) {
      const r = mkEl('sbrow mine'); r.appendChild(mkEl('hint sbname', '<b>You</b><br>stock ' + op.stockN));
      const sk = sbCardEl(op.stockTop); dragSrc(sk, { from: 'stock' }, my && op.stockTop); r.appendChild(sk);
      op.disc.forEach((d, i) => { const el = sbCardEl(d); dragSrc(el, { from: 'disc', i }, my && d); dropOn(el, x => { if (x.from === 'hand') send({ a: 'discard', card: x.card, to: i }); }, my); el.title = 'Your discard pile ' + (i + 1) + ' – drop a hand card here to end your turn'; r.appendChild(el); });
      area.appendChild(r);
      const h = mkEl('chand'); op.hand.forEach(k => { const el = sbCardEl(k); dragSrc(el, { from: 'hand', card: k.id }, my); h.appendChild(el); }); area.appendChild(h);
      area.appendChild(mkEl('hint', my ? 'Drag cards onto the piles in the middle. To end your turn drag a hand card onto one of your 4 discard piles.' : ''));
    }
  },
});

// =================== PHASE 10 ===================
export const PHASES = [
  [['set', 3], ['set', 3]], [['set', 3], ['run', 4]], [['set', 4], ['run', 4]], [['run', 7]], [['run', 8]],
  [['run', 9]], [['set', 4], ['set', 4]], [['color', 7]], [['set', 5], ['set', 2]], [['set', 5], ['set', 3]],
];
const PNAME = { set: 'set of', run: 'run of', color: 'cards of one color:' };
export const phaseText = i => PHASES[i].map(([k, n]) => k === 'color' ? n + ' cards of one color' : '1 ' + PNAME[k] + ' ' + n).join(' + ');
function p10Deck() { const d = []; let id = 0; for (const c of ['r', 'b', 'g', 'y']) for (let k = 0; k < 2; k++) for (let v = 1; v <= 12; v++) d.push({ id: id++, c, v }); for (let k = 0; k < 8; k++) d.push({ id: id++, c: 'w', v: 'W' }); for (let k = 0; k < 4; k++) d.push({ id: id++, c: 's', v: 'S' }); return shuffle(d); }
const isW = k => k.v === 'W';
// validate one group
export function validGroup(kind, n, cards, extend) {
  if (cards.length < n || cards.some(k => k.v === 'S')) return false;
  const nat = cards.filter(k => !isW(k)); if (!nat.length) return false;
  if (kind === 'set') return nat.every(k => k.v === nat[0].v);
  if (kind === 'color') return nat.every(k => k.c === nat[0].c);
  // run: naturals distinct, fit into a window of len cards within 1..12
  const vs = nat.map(k => k.v).sort((a, b) => a - b); for (let i = 1; i < vs.length; i++) if (vs[i] === vs[i - 1]) return false;
  const len = cards.length; if (len > 12) return false; const lo = vs[0], hi = vs[vs.length - 1]; if (hi - lo + 1 > len) return false;
  return Math.max(1, hi - len + 1) <= Math.min(lo, 12 - len + 1);
}
// split selected cards into the groups of a phase (brute force, max 12 cards)
export function splitPhase(phase, cards) {
  const spec = PHASES[phase]; if (spec.length === 1) return validGroup(spec[0][0], spec[0][1], cards) ? [cards] : null;
  const n = cards.length; if (n > 14) return null;
  for (let mask = 0; mask < (1 << n); mask++) {
    const a = cards.filter((_, i) => mask & (1 << i)), b = cards.filter((_, i) => !(mask & (1 << i)));
    if (validGroup(spec[0][0], spec[0][1], a) && validGroup(spec[1][0], spec[1][1], b)) return [a, b];
  }
  return null;
}
const p10Points = k => k.v === 'W' ? 25 : k.v === 'S' ? 15 : k.v >= 10 ? 10 : 5;
function p10CardEl(k, small) {
  const d = mkEl('p10card' + (small ? ' small' : '')); if (!k) { d.classList.add('empty'); return d; }
  if (k.back) { d.classList.add('back'); return d; }
  d.classList.add('c-' + k.c); d.innerHTML = `<span>${k.v === 'W' ? 'W' : k.v === 'S' ? '⊘' : k.v}</span>`; return d;
}
export const phase10 = cardTable({
  id: 'phase10', name: 'Phase 10', aliases: ['phase', 'p10'], help: 'Phase 10: draw, try to lay down your phase (sets, runs, colors), add cards to laid groups, discard one. First to finish phase 10 wins.',
  emptyPile: 100660, deckItem: 100660, pileItem: () => 100660, min: 2, max: 6,
  turnOf(g) { return g.st.order[g.st.turn]; },
  start(host, g, c) {
    g.p10 = g.p10 && !g.p10.over ? g.p10 : { phase: {}, score: {} };
    for (const p of g.seats) { const n = g.pname(host, p); if (g.p10.phase[n] === undefined) { g.p10.phase[n] = 0; g.p10.score[n] = 0; } }
    const deck = p10Deck(); const hands = {}; for (const p of g.seats) hands[p] = deck.splice(0, 10);
    g.st = { running: true, order: [...g.seats], turn: 0, deck, discard: [deck.shift()], hands, laid: {}, drew: false, skipNext: {}, log: [] };
    g.log('New Phase 10 round. ' + g.seats.map(p => g.pname(host, p) + ': phase ' + (g.p10.phase[g.pname(host, p)] + 1)).join(', '));
  },
  myPhase(host, g, p) { return g.p10.phase[g.pname(host, p)]; },
  nextTurn(host, g) {
    const st = g.st; let k = 0;
    do { st.turn = (st.turn + 1) % st.order.length; const p = st.order[st.turn]; if (st.skipNext[p]) { st.skipNext[p] = false; g.log(g.pname(host, p) + ' is skipped.'); } else break; } while (++k < 10);
    st.drew = false;
  },
  endRound(host, g, winner) {
    const st = g.st; st.running = false; const res = [];
    for (const p of st.order) { const n = g.pname(host, p); const pts = st.hands[p].reduce((a, k) => a + p10Points(k), 0); g.p10.score[n] += pts; if (st.laid[p]) g.p10.phase[n]++; res.push(n + ' +' + pts + (st.laid[p] ? ' ✓' : '')); }
    const done = st.order.map(p => g.pname(host, p)).filter(n => g.p10.phase[n] >= 10);
    if (done.length) { done.sort((a, b) => g.p10.score[a] - g.p10.score[b]); g.p10.over = true; st.note = done[0] + ' finished phase 10 and wins Phase 10!'; host.msgAll('Phase 10: ' + done[0] + ' wins!', 'green'); }
    else st.note = g.pname(host, winner) + ' went out. ' + res.join(', ') + '. Press "Start round" for the next round.';
    g.log(res.join(', '));
  },
  action(host, g, c, m) {
    const st = g.st; const p = c.id; if (st.order[st.turn] !== p) { host.msg(p, 'It is not your turn.'); return; }
    const hand = st.hands[p]; const take = ids => { const out = []; for (const id of ids) { const i = hand.findIndex(k => k.id === id); if (i < 0) return null; out.push(hand[i]); } return out; };
    if (m.a === 'draw' || m.a === 'take') {
      if (st.drew) { host.msg(p, 'You already drew a card.'); return; }
      if (m.a === 'take') { const top = st.discard[st.discard.length - 1]; if (!top || top.v === 'S') { host.msg(p, 'You cannot take a skip card.'); return; } hand.push(st.discard.pop()); g.log(c.name + ' takes the discarded card.'); }
      else { if (!st.deck.length) { const top = st.discard.pop(); st.deck = shuffle(st.discard); st.discard = [top]; } hand.push(st.deck.shift()); g.log(c.name + ' draws a card.'); }
      st.drew = true; return;
    }
    if (!st.drew) { host.msg(p, 'Draw a card first.'); return; }
    if (m.a === 'lay') {
      if (st.laid[p]) { host.msg(p, 'You already laid down your phase.'); return; }
      const cards = take(m.cards || []); if (!cards) return; const ph = phase10.myPhase(host, g, p);
      const groups = splitPhase(ph, cards); if (!groups) { host.msg(p, 'These cards do not make phase ' + (ph + 1) + ': ' + phaseText(ph)); return; }
      for (const k of cards) hand.splice(hand.indexOf(k), 1);
      st.laid[p] = groups.map((cs, i) => ({ kind: PHASES[ph][i][0], cards: cs })); g.log(c.name + ' lays down phase ' + (ph + 1) + '!'); host.sayAt(c.x, c.y, 'Phase ' + (ph + 1) + '!', 'orange');
      if (!hand.length) phase10.endRound(host, g, p); return;
    }
    if (m.a === 'hit') {
      if (!st.laid[p]) { host.msg(p, 'Lay down your own phase first.'); return; }
      const cards = take([m.card]); const grp = st.laid[m.owner] && st.laid[m.owner][m.gi | 0]; if (!cards || !grp) return;
      const nc = [...grp.cards, cards[0]]; if (!validGroup(grp.kind, 1, nc)) { host.msg(p, 'This card does not fit there.'); return; }
      grp.cards = nc; hand.splice(hand.indexOf(cards[0]), 1); g.log(c.name + ' adds a card to ' + g.pname(host, m.owner) + "'s " + grp.kind + '.');
      if (!hand.length) phase10.endRound(host, g, p); return;
    }
    if (m.a === 'discard') {
      const cards = take([m.card]); if (!cards) return; const k = cards[0]; hand.splice(hand.indexOf(k), 1); st.discard.push(k);
      if (k.v === 'S') { const nxt = st.order[(st.turn + 1) % st.order.length]; st.skipNext[nxt] = true; g.log(c.name + ' discards a skip – ' + g.pname(host, nxt) + ' has to sit out.'); } else g.log(c.name + ' discards.');
      if (!hand.length) { phase10.endRound(host, g, p); return; }
      phase10.nextTurn(host, g);
    }
  },
  onPlayerLeft(host, g, pid) { const st = g.st; const cur = st.order[st.turn]; st.order = st.order.filter(x => x !== pid); if (st.order.length < 2) { st.running = false; st.note = 'Not enough players.'; return; } if (cur === pid) { st.turn %= st.order.length; st.drew = false; } else st.turn = st.order.indexOf(cur); },
  view(host, g, pid) {
    const st = g.st; const P = g.p10 || { phase: {}, score: {} };
    const players = g.seats.map(p => { const n = g.pname(host, p); return { id: p, name: n, extra: 'phase ' + ((P.phase[n] ?? 0) + 1) + ' · ' + (P.score[n] ?? 0) + ' pts' + (st && st.hands[p] ? ' · ' + st.hands[p].length + ' cards' : '') }; });
    if (!st) return { players };
    const ph = P.phase[g.pname(host, pid)] ?? 0;
    return { players, turn: st.running ? st.order[st.turn] : null, drew: st.drew, top: st.discard[st.discard.length - 1] || null, deck: st.deck.length, hand: st.hands[pid] || [], myPhase: ph, phaseText: ph < 10 ? phaseText(ph) : 'done', laidMine: !!st.laid[pid],
      laid: st.order.filter(p => st.laid[p]).map(p => ({ owner: p, name: g.pname(host, p), groups: st.laid[p] })) };
  },
  render(area, op, api) {
    if (!op.hand) return; const my = op.running && op.turn === op.me; const send = m => api.send({ r: 'game', g: 'phase10', ...m });
    const B = api.win.body; B._p10sel = B._p10sel || new Set(); const sel = B._p10sel; for (const id of [...sel]) if (!op.hand.some(k => k.id === id)) sel.delete(id);
    area.appendChild(mkEl('gold', 'Your phase ' + (op.myPhase + 1) + ': ' + esc(op.phaseText) + (op.laidMine ? ' ✓ laid down' : '')));
    const mid = mkEl('cmid'); const dk = p10CardEl({ back: 1 }); dk.title = 'Draw from the deck'; if (my && !op.drew) { dk.classList.add('can'); dk.onclick = () => send({ a: 'draw' }); } mid.appendChild(dk);
    const pile = p10CardEl(op.top); pile.title = 'Click = take this card, drop a card here = discard'; if (my && !op.drew && op.top && op.top.v !== 'S') { pile.classList.add('can'); pile.onclick = () => send({ a: 'take' }); }
    dropOn(pile, d => send({ a: 'discard', card: d.card }), my && op.drew); mid.appendChild(pile); area.appendChild(mid);
    for (const L of op.laid || []) {
      const r = mkEl('p10laid'); r.appendChild(mkEl('hint', esc(L.name) + ':'));
      L.groups.forEach((gr, gi) => { const gEl = mkEl('p10grp'); gr.cards.forEach(k => gEl.appendChild(p10CardEl(k, true))); gEl.title = 'Select ONE card and click here to add it'; if (my && op.drew && op.laidMine) { gEl.classList.add('can'); gEl.onclick = () => { if (sel.size === 1) { send({ a: 'hit', card: [...sel][0], owner: L.owner, gi }); sel.clear(); } }; dropOn(gEl, d => send({ a: 'hit', card: d.card, owner: L.owner, gi }), true); } r.appendChild(gEl); });
      area.appendChild(r);
    }
    const h = mkEl('chand'); const sorted = [...op.hand].sort((a, b) => (a.v === 'W' ? 99 : a.v === 'S' ? 98 : a.v) - (b.v === 'W' ? 99 : b.v === 'S' ? 98 : b.v));
    sorted.forEach(k => { const el = p10CardEl(k); if (sel.has(k.id)) el.classList.add('sel'); el.onclick = () => { if (sel.has(k.id)) sel.delete(k.id); else sel.add(k.id); el.classList.toggle('sel'); }; dragSrc(el, { card: k.id }, my && op.drew); h.appendChild(el); });
    area.appendChild(h);
    if (my) {
      const r = mkEl('btnrow'); const b = (t, fn, dis) => { const x = document.createElement('button'); x.textContent = t; x.disabled = !!dis; x.onclick = fn; r.appendChild(x); };
      b('Lay down selected as phase', () => { send({ a: 'lay', cards: [...sel] }); sel.clear(); }, !op.drew || op.laidMine);
      b('Discard selected', () => { if (sel.size !== 1) { api.confirm('Select exactly one card to discard.'); return; } send({ a: 'discard', card: [...sel][0] }); sel.clear(); }, !op.drew);
      area.appendChild(r);
      area.appendChild(mkEl('hint', !op.drew ? 'Draw a card (deck) or take the top discard.' : 'Click cards to select them. Lay down your phase, add single cards to laid groups (select + click the group), then discard one card.'));
    }
  },
});
phase10.saveState = () => ({ p10: phase10.p10 || null }); phase10.loadState = (host, s) => { if (s && s.p10) phase10.p10 = s.p10; };

export default [skipbo, phase10];
