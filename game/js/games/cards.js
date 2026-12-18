// Card tables in the lounge: UNO, Mau Mau, Schwimmen (31), Blackjack.
// The host keeps all cards; every player only receives his own hand (plus what is public).
import { put, lever } from './common.js';
import { CUSTOM, unoItem, frItem } from '../custom.js';

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const SUIT = { c: '♣', s: '♠', h: '♥', d: '♦' }; const SUITNAME = { c: 'Clubs', s: 'Spades', h: 'Hearts', d: 'Diamonds' };
const RED = s => s === 'h' || s === 'd';
function frDeck(short, decks = 1) {
  const ranks = short ? ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'] : ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']; const d = []; let id = 0;
  for (let k = 0; k < decks; k++) for (const s of ['c', 's', 'h', 'd']) for (const r of ranks) d.push({ id: id++, s, r });
  return shuffle(d);
}

// =================== generic card table ===================
function cardTable(def) {
  const g = {
    id: def.id, name: def.name, aliases: def.aliases || [], help: def.help || '', actions: {}, isCards: true,
    seats: [], watchers: new Set(), st: null,
    setup(host) {
      const L = host.layout[def.id] || {}; const t = L.table || [0, 0, 0, 0];
      g.table = t; g.spawn = L.spawn; g.area = [t[0] - 2, t[1] - 2, t[2] + 2, t[3] + 2]; g.seats = []; g.watchers = new Set(); g.st = null;
      g.pileItem = put(host.world, t[0] + 1, t[1] + 1, def.emptyPile, { tag: { zone: def.id, pile: true }, fix: 1 });
      g.deckItem = put(host.world, t[0] + 2, t[1] + 1, def.deckItem, { tag: { zone: def.id, deck: true }, fix: 1 });
      lever(host, t[2] + 3, t[1], def.id, 'reset', 'Reset ' + def.name + ' (end the round)');
      g.actions.reset = (host, c) => { g.st = null; g.setPile(host, null); if (def.onReset) def.onReset(host, g); g.broadcast(host, 'The table was reset' + (c ? ' by ' + c.name : '') + '.'); };
      if (def.onSetup) def.onSetup(host, g);
    },
    setPile(host, card) { const id = card ? def.pileItem(card) : def.emptyPile; if (host.world.findItem(g.pileItem.u)) host.transform(g.pileItem.u, id); },
    onUse(host, c, it, x, y) {
      const t = g.table; if (!(x >= t[0] && x <= t[2] && y >= t[1] && y <= t[3])) return false;
      g.join(host, c); return true;
    },
    onLeave(host, pid) { if (g.seats.includes(pid) || g.watchers.has(pid)) g.leave(host, pid, true); },
    pname(host, pid) { if (pid < 0) return (g.bots && g.bots.get(pid)) || 'Bot'; const c = host.world.creatures.get(pid); return c ? c.name : '?'; },
    botCreature(pid) { const t = g.table; return { id: pid, name: g.pname(null, pid), x: t[0] + 1, y: t[1] - 1, bot: true }; },
    botStep(host) {
      if (!def.botMove || !g.st || !g.st.running || g._botT) return; const p = def.turnOf ? def.turnOf(g) : null; if (p === null || p === undefined || p >= 0) return;
      g._botT = host.later(1000 + Math.random() * 600, () => { g._botT = null; if (!g.st || !g.st.running) return; try { def.botMove(host, g, g.botCreature(p)); } catch (e) { console.error(e); } g.broadcast(host); g.botStep(host); });
    },
    join(host, c) {
      if (!g.seats.includes(c.id)) {
        if (g.st && g.st.running && !def.joinRunning) { g.watchers.add(c.id); g.send(host, c.id, 'A round is running – you watch and can play in the next round.'); return; }
        if (g.seats.length >= (def.max || 8)) { host.msg(c.id, 'The table is full.'); return; }
        g.seats.push(c.id); g.watchers.delete(c.id); host.msgAll(c.name + ' sits down at the ' + def.name + ' table.', 'green');
        if (def.onSeat) def.onSeat(host, g, c);
      }
      g.broadcast(host);
    },
    leave(host, pid, silent) {
      const wasSeated = g.seats.includes(pid); g.seats = g.seats.filter(p => p !== pid); g.watchers.delete(pid);
      host.gameState(pid, { g: def.id, close: true }); if (!wasSeated) return;
      if (g.st && g.st.running && def.onPlayerLeft) def.onPlayerLeft(host, g, pid);
      if (!silent) host.msgAll(g.pname(host, pid) + ' left the ' + def.name + ' table.', 'green');
      g.broadcast(host);
    },
    onAction(host, c, m) {
      if (m.a === 'view') { if (!g.seats.includes(c.id)) g.watchers.add(c.id); g.send(host, c.id); return; }
      if (m.a === 'join') return g.join(host, c);
      if ((m.a === 'addbot' || m.a === 'removebot') && def.botMove) {
        if (g.st && g.st.running) { host.msg(c.id, 'Wait until the round is over.'); return; }
        g.bots = g.bots || new Map();
        if (m.a === 'addbot') { if (g.seats.length >= (def.max || 8)) { host.msg(c.id, 'The table is full.'); return; } let id = -1; while (g.bots.has(id)) id--; const n = ['Bubble', 'Cipfried', 'Rookie', 'Ferumbot', 'Dwarfy', 'Elfine', 'Orcy', 'Tibianus'][-id - 1] || 'Bot'; g.bots.set(id, n + ' (Bot)'); g.seats.push(id); }
        else { const id = [...g.seats].reverse().find(p => p < 0); if (id !== undefined) { g.seats = g.seats.filter(p => p !== id); g.bots.delete(id); } }
        g.broadcast(host); return;
      }
      if (m.a === 'leave') return g.leave(host, c.id);
      if (m.a === 'start') {
        if (g.st && g.st.running) { host.msg(c.id, 'A round is already running.'); return; }
        if (!g.seats.includes(c.id)) { host.msg(c.id, 'Sit down first.'); return; }
        if (g.seats.length < (def.min || 2)) { host.msg(c.id, 'You need at least ' + (def.min || 2) + ' players at the table.'); return; }
        for (const w of g.watchers) if (!g.seats.includes(w) && g.seats.length < (def.max || 8)) g.seats.push(w); g.watchers.clear();
        def.start(host, g, c); g.broadcast(host); g.botStep(host); return;
      }
      if (m.a === 'rule' && def.rules) { if (g.st && g.st.running) { host.msg(c.id, 'Rules can only be changed between rounds.'); return; } g.rs = g.rs || {}; if (def.rules.some(r => r[0] === m.k)) { g.rs[m.k] = !g.rs[m.k]; host.msgAll(def.name + ' rule "' + def.rules.find(r => r[0] === m.k)[1] + '": ' + (g.rs[m.k] ? 'ON' : 'OFF'), 'green'); } g.broadcast(host); return; }
      if (!g.st || !g.st.running) return;
      if (!g.seats.includes(c.id)) return;
      def.action(host, g, c, m); g.broadcast(host); g.botStep(host);
    },
    log(text) { if (g.st) { g.st.log = g.st.log || []; g.st.log.unshift(text); g.st.log.length = Math.min(g.st.log.length, 8); } },
    send(host, pid, note) {
      const base = { g: def.id, title: def.name, seated: g.seats.includes(pid), me: pid, running: !!(g.st && g.st.running), note: note || (g.st && g.st.note) || '', log: g.st ? (g.st.log || []).slice(0, 6) : [],
        players: g.seats.map(p => ({ id: p, name: g.pname(host, p) })), rules: def.rules ? def.rules.map(([k, label]) => ({ k, label, on: !!(g.rs && g.rs[k]) })) : null, bots: !!def.botMove };
      host.gameState(pid, Object.assign(base, def.view(host, g, pid)));
    },
    broadcast(host, note) { if (g.st && note) g.st.note = note; for (const p of new Set([...g.seats, ...g.watchers])) if (p >= 0) g.send(host, p, note); },
    commands: { [def.id]: (host, c, args) => g.onAction(host, c, { a: ['join', 'start', 'leave'].includes((args[0] || '').toLowerCase()) ? args[0].toLowerCase() : 'join' }) },
    ui: {
      init(api) { },
      update(op, api) {
        const w = api.win; if (op.close) { w.hide(); return; }
        w.show(op.title); const b = w.body; b.innerHTML = ''; window._gwGame = op.g; window._gwSeated = op.seated;
        const turnId = op.turn;
        const head = document.createElement('div'); head.className = 'cplayers';
        head.innerHTML = (op.players || []).map(p => `<span class="${p.id === turnId && op.running ? 'turn' : ''}${p.out ? ' out' : ''}">${p.id === turnId && op.running ? '▶ ' : ''}${esc(p.name)}${p.extra ? ' <i>' + esc(p.extra) + '</i>' : ''}</span>`).join('');
        b.appendChild(head);
        const area = document.createElement('div'); area.className = 'carea'; b.appendChild(area);
        def.render(area, op, api);
        const note = document.createElement('div'); note.className = 'gold cnote';
        note.textContent = op.note || (op.running ? (turnId === op.me ? 'Your turn!' : 'Waiting for ' + ((op.players || []).find(p => p.id === turnId) || {}).name + '…') : (op.seated ? 'Press "Start round" when everybody sits.' : 'Sit down to play.'));
        b.appendChild(note);
        const btns = document.createElement('div'); btns.className = 'btnrow';
        const mk = (t, a, dis, extra) => { const x = document.createElement('button'); x.textContent = t; x.disabled = !!dis; x.onclick = () => api.send({ r: 'game', g: op.g, a, ...(extra || {}) }); btns.appendChild(x); };
        if (!op.seated) mk(op.running && !def.joinRunning ? 'Watch (join next round)' : 'Sit down', 'join');
        else {
          if (!op.running) mk('Start round', 'start');
          if (!op.running && op.bots) { mk('+ Bot', 'addbot'); if ((op.players || []).some(p => p.id < 0)) mk('− Bot', 'removebot'); }
          if (op.running && def.buttons) def.buttons(op, mk);
          mk('Leave table', 'leave');
        }
        b.appendChild(btns);
        if (op.rules && !op.running && op.seated) { const rb = document.createElement('div'); rb.className = 'hint crules'; rb.innerHTML = '<b>House rules:</b> '; for (const r of op.rules) { const l = document.createElement('label'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = r.on; cb.onchange = () => api.send({ r: 'game', g: op.g, a: 'rule', k: r.k }); l.appendChild(cb); l.appendChild(document.createTextNode(' ' + r.label + '  ')); rb.appendChild(l); } b.appendChild(rb); }
        else if (op.rules && op.rules.some(r => r.on)) { const rb = document.createElement('div'); rb.className = 'hint'; rb.textContent = 'Rules: ' + op.rules.filter(r => r.on).map(r => r.label).join(', '); b.appendChild(rb); }
        if (op.log && op.log.length) { const lg = document.createElement('div'); lg.className = 'hint clog'; lg.innerHTML = op.log.map(l => '• ' + esc(l)).join('<br>'); b.appendChild(lg); }
      },
    },
  };
  for (const k of Object.keys(def)) if (!(k in g)) g[k] = def[k];
  return g;
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// =================== card rendering helpers (client) ===================
const UNO_CSS = { r: '#e02424', b: '#1f6fe0', g: '#1fae3a', y: '#f2c21a', w: '#222' };
const UNO_NAME = { r: 'Red', b: 'Blue', g: 'Green', y: 'Yellow', w: 'Wild' };
const unoLabel = v => ({ skip: '⊘', rev: '⇄', '+2': '+2', '+4': '+4', wild: '★' }[v] || v);
function unoCardEl(card) {
  const d = document.createElement('div'); d.className = 'unocard';
  d.style.background = card.c === 'w' ? 'conic-gradient(#e02424 0 25%, #f2c21a 0 50%, #1fae3a 0 75%, #1f6fe0 0)' : UNO_CSS[card.c];
  d.innerHTML = `<span class="tl">${unoLabel(card.v)}</span><span class="mid">${unoLabel(card.v)}</span>`; return d;
}
function frCardEl(card, small) {
  const d = document.createElement('div'); d.className = 'frcard' + (small ? ' small' : '');
  if (!card) { d.classList.add('back'); return d; }
  if (RED(card.s)) d.classList.add('red');
  d.innerHTML = `<span class="tl">${card.r}<br>${SUIT[card.s]}</span><span class="mid">${SUIT[card.s]}</span><span class="br">${card.r}</span>`; return d;
}
function backEl(cls) { const d = document.createElement('div'); d.className = cls + ' back'; return d; }
// drag & drop (HTML5): draggable cards, drop zones
function draggable(el, data, enabled) { if (!enabled) return; el.draggable = true; el.classList.add('can'); el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', JSON.stringify(data)); el.classList.add('dragging'); }); el.addEventListener('dragend', () => el.classList.remove('dragging')); }
function dropZone(el, fn, enabled) {
  if (!enabled) return; el.classList.add('dropzone');
  el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('over'); try { fn(JSON.parse(e.dataTransfer.getData('text/plain'))); } catch (x) { } });
}
function pickFrom(api, title, options) {
  return new Promise(res => {
    const ov = document.createElement('div'); ov.className = 'unopick'; ov.innerHTML = '<div>' + title + '</div>';
    for (const [val, label, bg] of options) { const x = document.createElement('button'); x.innerHTML = label; if (bg) x.style.background = bg; x.onclick = () => { ov.remove(); res(val); }; ov.appendChild(x); }
    const cancel = document.createElement('button'); cancel.textContent = 'Cancel'; cancel.onclick = () => { ov.remove(); res(null); }; ov.appendChild(cancel);
    api.win.body.appendChild(ov);
  });
}
// middle area: deck (click/drag to draw) + discard pile (drop zone)
function tableMiddle(area, op, api, topEl, info, myTurn, onDrop, canDraw) {
  const mid = document.createElement('div'); mid.className = 'cmid';
  const deck = backEl(op.g === 'uno' ? 'unocard' : 'frcard'); deck.title = 'Draw a card'; const dc = document.createElement('span'); dc.className = 'deckcount'; dc.textContent = op.deck != null ? op.deck : ''; deck.appendChild(dc);
  if (myTurn && canDraw) { deck.classList.add('can'); deck.onclick = () => api.send({ r: 'game', g: op.g, a: 'draw' }); }
  const pile = document.createElement('div'); pile.className = 'cpile'; if (topEl) pile.appendChild(topEl); else pile.textContent = '–';
  dropZone(pile, onDrop, myTurn || op.jumpIn);
  const inf = document.createElement('div'); inf.className = 'cinfo'; inf.innerHTML = info || '';
  mid.appendChild(deck); mid.appendChild(pile); mid.appendChild(inf); area.appendChild(mid);
  return { pile, deck };
}

// =================== UNO ===================
function unoDeck() {
  const d = []; let id = 0;
  for (const c of ['r', 'b', 'g', 'y']) { d.push({ id: id++, c, v: '0' }); for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2']) { d.push({ id: id++, c, v }); d.push({ id: id++, c, v }); } }
  for (let i = 0; i < 4; i++) { d.push({ id: id++, c: 'w', v: 'wild' }); d.push({ id: id++, c: 'w', v: '+4' }); }
  return shuffle(d);
}
// shared "shedding" logic (UNO + Mau Mau)
function drawCards(st, n, pid, reshuffle) {
  const got = [];
  for (let i = 0; i < n; i++) {
    if (!st.deck.length) { const top = st.discard.pop(); st.deck = shuffle(st.discard); st.discard = [top]; }
    if (!st.deck.length) break; const c = st.deck.shift(); st.hands[pid].push(c); got.push(c);
  }
  return got;
}
function advance(st, steps = 1) { const n = st.order.length; st.turn = ((st.turn + st.dir * steps) % n + n) % n; st.drew = false; }

export const uno = cardTable({
  id: 'uno', name: 'UNO', aliases: ['uno'], help: 'UNO: right-click the table to sit down, drag your card onto the pile',
  emptyPile: CUSTOM.uno_w, deckItem: CUSTOM.uno_deck, pileItem: card => unoItem(card), min: 2, max: 8,
  rules: [['drawUntil', 'Draw until you can play'], ['stack', 'Stack +2/+4'], ['sevenZero', '7 = swap hands, 0 = pass hands on'], ['jumpIn', 'Jump-in (identical card out of turn)'], ['forcePlay', 'Drawn card must be played if possible']],
  turnOf(g) { return g.st.order[g.st.turn]; },
  start(host, g, c) {
    const deck = unoDeck(); const hands = {}; for (const p of g.seats) hands[p] = deck.splice(0, 7);
    let first; do { first = deck.shift(); if (first.c === 'w') deck.push(first); } while (first.c === 'w');
    const st = g.st = { running: true, deck, discard: [first], color: first.c, order: [...g.seats], turn: 0, dir: 1, hands, drew: false, penalty: 0, log: [], rules: { ...(g.rs || {}) } };
    if (first.v === 'rev') st.dir = -1;
    if (first.v === 'skip') advance(st);
    if (first.v === '+2') { drawCards(st, 2, st.order[0]); advance(st); }
    g.setPile(host, first); g.log(c.name + ' started a new round.' + (Object.values(st.rules).some(Boolean) ? ' House rules: ' + uno.rules.filter(r => st.rules[r[0]]).map(r => r[1]).join(', ') + '.' : ''));
  },
  playable(st, card) {
    const top = st.discard[st.discard.length - 1];
    if (st.penalty > 0) return card.v === '+4' || (card.v === '+2' && top.v === '+2');
    return card.c === 'w' || card.c === st.color || card.v === top.v;
  },
  action(host, g, c, m) {
    const st = g.st; const R = st.rules; const hand = st.hands[c.id]; if (!hand) return;
    const myTurn = st.order[st.turn] === c.id;
    if (m.a === 'play' && !myTurn && R.jumpIn) {
      const top = st.discard[st.discard.length - 1]; const card = hand.find(k => k.id === m.card);
      if (card && card.c !== 'w' && top.c === card.c && top.v === card.v && st.penalty === 0) { st.turn = st.order.indexOf(c.id); st.drew = false; g.log(c.name + ' jumps in!'); host.sayAt(c.x, c.y, 'Jump-in!', 'orange'); }
    }
    if (st.order[st.turn] !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    if (m.a === 'draw') {
      if (st.penalty > 0) { const n = st.penalty; drawCards(st, n, c.id); st.penalty = 0; g.log(c.name + ' draws ' + n + ' cards.'); advance(st); return; }
      if (st.drew) { host.msg(c.id, 'You already drew – play the card or pass.'); return; }
      let card, n = 0;
      do { [card] = drawCards(st, 1, c.id); n++; } while (R.drawUntil && card && !uno.playable(st, card) && n < 40);
      st.drew = true; g.log(c.name + ' draws ' + (n > 1 ? n + ' cards' : 'a card') + '.');
      if (!card || !uno.playable(st, card)) { advance(st); g.log(c.name + ' cannot play – next player.'); }
      return;
    }
    if (m.a === 'pass') { if (!st.drew) { host.msg(c.id, 'Draw a card first.'); return; } if (R.forcePlay) { const last = hand[hand.length - 1]; if (last && uno.playable(st, last)) { host.msg(c.id, 'House rule: you have to play the drawn card.'); return; } } g.log(c.name + ' passes.'); advance(st); return; }
    if (m.a === 'play') {
      const idx = hand.findIndex(k => k.id === m.card); if (idx < 0) return; const card = hand[idx];
      if (!uno.playable(st, card)) { host.msg(c.id, st.penalty ? 'Stack a +2/+4 or draw ' + st.penalty + ' cards.' : 'You cannot play this card.'); return; }
      if (st.drew && idx !== hand.length - 1) { host.msg(c.id, 'After drawing you can only play the drawn card.'); return; }
      if (card.c === 'w' && !['r', 'b', 'g', 'y'].includes(m.color)) { host.msg(c.id, 'Choose a color.'); return; }
      hand.splice(idx, 1); st.discard.push(card); st.color = card.c === 'w' ? m.color : card.c;
      g.setPile(host, card); host.effect(g.table[0] + 1, g.table[1] + 1, 13);
      let txt = c.name + ' plays ' + (card.c === 'w' ? '' : UNO_NAME[card.c] + ' ') + unoLabel(card.v) + (card.c === 'w' ? ' and wishes ' + UNO_NAME[st.color] : '') + '.';
      if (hand.length === 1) { host.sayAt(c.x, c.y, 'UNO!', 'yellow', c.name); txt += ' UNO!'; }
      if (!hand.length) { st.running = false; g.log(txt); host.sayAt(g.table[0] + 1, g.table[1], c.name + ' wins UNO!', 'green'); host.effect(g.table[0] + 1, g.table[1] + 1, 30); st.note = c.name + ' wins the round! Press "Start round" for a new one.'; return; }
      if (R.sevenZero && card.v === '7' && st.order.length > 1) {
        let t = st.order.includes(m.target) && m.target !== c.id ? m.target : st.order.filter(p => p !== c.id).sort((a, b) => st.hands[a].length - st.hands[b].length)[0];
        [st.hands[c.id], st.hands[t]] = [st.hands[t], st.hands[c.id]]; txt += ' Swaps hands with ' + g.pname(host, t) + '.';
      }
      if (R.sevenZero && card.v === '0') { const o = st.order; const hs = o.map(p => st.hands[p]); o.forEach((p, i) => { st.hands[o[(i + st.dir + o.length) % o.length]] = hs[i]; }); txt += ' Everybody passes their hand on.'; }
      if (card.v === 'rev') { st.dir *= -1; if (st.order.length === 2) advance(st); }
      if (card.v === 'skip') advance(st);
      if (card.v === '+2' || card.v === '+4') {
        const n = card.v === '+2' ? 2 : 4;
        if (R.stack) { st.penalty += n; advance(st); txt += ' ' + g.pname(host, st.order[st.turn]) + ' has to stack or draw ' + st.penalty + '.'; g.log(txt); st.drew = false; return; }
        advance(st); const victim = st.order[st.turn]; drawCards(st, n, victim); txt += ' ' + g.pname(host, victim) + ' draws ' + n + ' and is skipped.';
      }
      advance(st); g.log(txt); st.note = '';
    }
  },
  botMove(host, g, c) {
    const st = g.st; const hand = st.hands[c.id]; if (!hand) return;
    const best = () => {
      const ok = hand.filter(k => uno.playable(st, k)); if (!ok.length) return null;
      const score = k => (k.c === 'w' ? 0 : 10) + (k.c === st.color ? 5 : 0) + (['+2', 'skip', 'rev'].includes(k.v) ? 3 : 0) + (k.v === '+4' ? 1 : 0);
      return ok.sort((a, b) => score(b) - score(a))[0];
    };
    const colorFor = () => { const cnt = { r: 0, b: 0, g: 0, y: 0 }; for (const k of hand) if (cnt[k.c] !== undefined) cnt[k.c]++; return Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0]; };
    let card = st.drew ? (uno.playable(st, hand[hand.length - 1]) ? hand[hand.length - 1] : null) : best();
    if (!card) { if (!st.drew) { uno.action(host, g, c, { a: 'draw' }); if (st.running && st.order[st.turn] === c.id && st.drew) { const last = hand[hand.length - 1]; if (last && uno.playable(st, last)) uno.action(host, g, c, { a: 'play', card: last.id, color: colorFor() }); else uno.action(host, g, c, { a: 'pass' }); } } else uno.action(host, g, c, { a: 'pass' }); return; }
    uno.action(host, g, c, { a: 'play', card: card.id, color: colorFor() });
  },
  onPlayerLeft(host, g, pid) { const st = g.st; delete st.hands[pid]; st.order = st.order.filter(p => p !== pid); if (st.order.length < 2) { st.running = false; st.note = 'Not enough players – round ended.'; } else st.turn %= st.order.length; },
  view(host, g, pid) {
    const st = g.st; if (!st) return {};
    return { players: (st.running ? st.order : g.seats).map(p => ({ id: p, name: g.pname(host, p), extra: st.hands[p] ? st.hands[p].length + ' cards' : '' })), top: st.discard[st.discard.length - 1], color: st.color, turn: st.running ? st.order[st.turn] : null, dir: st.dir, hand: st.hands[pid] || [], drew: st.drew && st.order[st.turn] === pid, deck: st.deck.length, penalty: st.penalty || 0, swap7: !!(st.rules && st.rules.sevenZero), jumpIn: !!(st.rules && st.rules.jumpIn) };
  },
  render(area, op, api) {
    const myTurn = op.running && op.turn === op.me;
    const play = async card => {
      let color; if (card.c === 'w') { color = await pickFrom(api, 'Choose a color:', ['r', 'b', 'g', 'y'].map(c => [c, UNO_NAME[c], UNO_CSS[c]])); if (!color) return; }
      let target; if (op.swap7 && card.v === '7') { const others = (op.players || []).filter(p => p.id !== op.me); target = await pickFrom(api, 'Swap hands with:', others.map(p => [p.id, p.name + ' (' + (p.extra || '') + ')'])); if (target === null) return; }
      api.send({ r: 'game', g: 'uno', a: 'play', card: card.id, color, target });
    };
    if (op.top) {
      tableMiddle(area, op, api, unoCardEl(op.top), `Color: <b style="color:${op.color === 'w' ? '#fff' : UNO_CSS[op.color]}">${UNO_NAME[op.color]}</b><br>Direction: ${op.dir === 1 ? '↻' : '↺'}<br>${op.penalty ? '<b style="color:#ff6060">Stack or draw ' + op.penalty + '!</b><br>' : ''}${op.drew ? 'Play the drawn card or pass.' : ''}`, myTurn, d => { const card = (op.hand || []).find(k => k.id === d.card); if (card) play(card); }, !op.drew);
    }
    if (op.hand && op.hand.length) {
      const hand = document.createElement('div'); hand.className = 'chand';
      const top = op.top; const playable = c => op.penalty ? (c.v === '+4' || (c.v === '+2' && top && top.v === '+2')) : (c.c === 'w' || c.c === op.color || (top && c.v === top.v));
      op.hand.forEach((card, i) => { const el = unoCardEl(card); const jump = op.jumpIn && !myTurn && op.running && top && card.c !== 'w' && card.c === top.c && card.v === top.v && !op.penalty; const ok = jump || (myTurn && (!op.drew || i === op.hand.length - 1) && playable(card)); if (myTurn && !ok) el.classList.add('dim'); draggable(el, { card: card.id }, ok); if (ok) el.ondblclick = () => play(card); hand.appendChild(el); });
      area.appendChild(hand);
    }
  },
  buttons(op, mk) { const my = op.turn === op.me; mk(op.penalty ? 'Draw ' + op.penalty : 'Draw', 'draw', !my || (op.drew && !op.penalty)); mk('Pass', 'pass', !my || !op.drew); },
});

// =================== MAU MAU ===================
const MM_PLAYABLE = (st, card) => {
  const top = st.discard[st.discard.length - 1];
  if (st.penalty > 0) return card.r === '7';
  if (card.r === 'J') return top.r !== 'J';
  return card.s === st.suit || card.r === top.r;
};
export const maumau = cardTable({
  id: 'maumau', name: 'Mau Mau', aliases: ['mau', 'maumau'], help: 'Mau Mau: suit or rank, 7 = next draws 2 (stackable), 8 = skip, J = wish a suit',
  emptyPile: 100660, deckItem: 100660, pileItem: card => frItem(card), min: 2, max: 6,
  start(host, g, c) {
    const deck = frDeck(true); const hands = {}; for (const p of g.seats) hands[p] = deck.splice(0, 5);
    const first = deck.shift();
    const st = g.st = { running: true, deck, discard: [first], suit: first.s, order: [...g.seats], turn: 0, dir: 1, hands, drew: false, penalty: 0, log: [] };
    if (first.r === '7') st.penalty = 2; if (first.r === '8') advance(st);
    g.setPile(host, first); g.log(c.name + ' started a new round.');
  },
  action(host, g, c, m) {
    const st = g.st; if (st.order[st.turn] !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    const hand = st.hands[c.id];
    if (m.a === 'draw') {
      if (st.penalty > 0) { drawCards(st, st.penalty, c.id); g.log(c.name + ' draws ' + st.penalty + ' cards.'); st.penalty = 0; advance(st); return; }
      if (st.drew) { host.msg(c.id, 'You already drew – play it or pass.'); return; }
      const [card] = drawCards(st, 1, c.id); st.drew = true; g.log(c.name + ' draws a card.');
      if (!card || !MM_PLAYABLE(st, card)) { advance(st); g.log(c.name + ' cannot play – next player.'); }
      return;
    }
    if (m.a === 'pass') { if (!st.drew) { host.msg(c.id, 'Draw a card first.'); return; } advance(st); g.log(c.name + ' passes.'); return; }
    if (m.a === 'play') {
      const idx = hand.findIndex(k => k.id === m.card); if (idx < 0) return; const card = hand[idx];
      if (!MM_PLAYABLE(st, card)) { host.msg(c.id, st.penalty ? 'You have to play a 7 or draw ' + st.penalty + ' cards.' : 'You cannot play this card.'); return; }
      if (st.drew && idx !== hand.length - 1) { host.msg(c.id, 'After drawing you can only play the drawn card.'); return; }
      if (card.r === 'J' && !SUIT[m.suit]) { host.msg(c.id, 'Wish a suit.'); return; }
      hand.splice(idx, 1); st.discard.push(card); st.suit = card.r === 'J' ? m.suit : card.s;
      g.setPile(host, card); host.effect(g.table[0] + 1, g.table[1] + 1, 13);
      let txt = c.name + ' plays ' + card.r + SUIT[card.s] + (card.r === 'J' ? ' and wishes ' + SUITNAME[st.suit] : '') + '.';
      if (hand.length === 1) { host.sayAt(c.x, c.y, 'Mau!', 'yellow', c.name); }
      if (!hand.length) { st.running = false; host.sayAt(c.x, c.y, 'Mau Mau!', 'yellow', c.name); host.effect(g.table[0] + 1, g.table[1] + 1, 30); g.log(txt); st.note = c.name + ' wins (Mau Mau)! Press "Start round" for a new one.'; return; }
      if (card.r === '7') { st.penalty += 2; txt += ' Next player draws ' + st.penalty + ' or plays a 7.'; }
      if (card.r === '8') { advance(st); txt += ' ' + g.pname(host, st.order[st.turn]) + ' is skipped.'; }
      advance(st); g.log(txt); st.note = '';
    }
  },
  onPlayerLeft(host, g, pid) { const st = g.st; delete st.hands[pid]; st.order = st.order.filter(p => p !== pid); if (st.order.length < 2) { st.running = false; st.note = 'Not enough players – round ended.'; } else st.turn %= st.order.length; },
  view(host, g, pid) {
    const st = g.st; if (!st) return {};
    return { players: (st.running ? st.order : g.seats).map(p => ({ id: p, name: g.pname(host, p), extra: st.hands[p] ? st.hands[p].length + ' cards' : '' })), top: st.discard[st.discard.length - 1], suit: st.suit, penalty: st.penalty, turn: st.running ? st.order[st.turn] : null, hand: st.hands[pid] || [], drew: st.drew && st.order[st.turn] === pid, deck: st.deck.length, penalty: st.penalty || 0, swap7: !!(st.rules && st.rules.sevenZero), jumpIn: !!(st.rules && st.rules.jumpIn) };
  },
  render(area, op, api) {
    const myTurn = op.running && op.turn === op.me;
    const play = async card => { let suit; if (card.r === 'J') { suit = await pickFrom(api, 'Wish a suit:', ['c', 's', 'h', 'd'].map(s => [s, SUIT[s] + ' ' + SUITNAME[s], RED(s) ? '#a01010' : '#222'])); if (!suit) return; } api.send({ r: 'game', g: 'maumau', a: 'play', card: card.id, suit }); };
    if (op.top) tableMiddle(area, op, api, frCardEl(op.top), `Suit: <b class="${RED(op.suit) ? 'redtxt' : ''}">${SUIT[op.suit]} ${SUITNAME[op.suit]}</b>${op.penalty ? '<br><b class="redtxt">Draw ' + op.penalty + ' or play a 7!</b>' : ''}${op.drew ? '<br>Play the drawn card or pass.' : ''}`, myTurn, d => { const card = (op.hand || []).find(k => k.id === d.card); if (card) play(card); }, !op.drew);
    const playable = c => op.top && MM_PLAYABLE({ discard: [op.top], suit: op.suit, penalty: op.penalty || 0 }, c);
    if (op.hand && op.hand.length) { const hand = document.createElement('div'); hand.className = 'chand'; op.hand.forEach((card, i) => { const el = frCardEl(card); const ok = myTurn && (!op.drew || i === op.hand.length - 1) && playable(card); if (myTurn && !ok) el.classList.add('dim'); draggable(el, { card: card.id }, ok); if (ok) el.ondblclick = () => play(card); hand.appendChild(el); }); area.appendChild(hand); }
  },
  buttons(op, mk) { const my = op.turn === op.me; mk(op.penalty ? 'Draw ' + op.penalty : 'Draw', 'draw', !my || op.drew); mk('Pass', 'pass', !my || !op.drew); },
});

// =================== SCHWIMMEN (31) ===================
const VAL = r => r === 'A' ? 11 : ['K', 'Q', 'J', '10'].includes(r) ? 10 : parseInt(r);
export function swimScore(h) {
  if (h.length === 3 && h[0].r === h[1].r && h[1].r === h[2].r) return h[0].r === 'A' ? 33 : 30.5;
  let best = 0; for (const s of ['c', 's', 'h', 'd']) best = Math.max(best, h.filter(c => c.s === s).reduce((a, c) => a + VAL(c.r), 0)); return best;
}
export const schwimmen = cardTable({
  id: 'schwimmen', name: 'Schwimmen (31)', aliases: ['31', 'schwimmen', 'swim'], help: 'Schwimmen: swap cards with the table to collect 31 in one suit, knock when you are happy',
  emptyPile: 100660, deckItem: 100660, pileItem: card => frItem(card), min: 2, max: 8,
  onSeat(host, g, c) { g.lives = g.lives || {}; if (g.lives[c.id] === undefined) g.lives[c.id] = 3; },
  start(host, g, c) {
    g.lives = g.lives || {}; for (const p of g.seats) if (g.lives[p] === undefined || g.gameOver) g.lives[p] = 3; g.gameOver = false;
    const order = g.seats.filter(p => g.lives[p] >= 0); if (order.length < 2) { host.msg(c.id, 'Not enough players with lives left.'); return; }
    const deck = frDeck(true); const hands = {}; for (const p of order) hands[p] = deck.splice(0, 3);
    const st = g.st = { running: true, deck, table: deck.splice(0, 3), order, turn: 0, dir: 1, hands, passes: 0, knocker: null, reveal: null, log: [] };
    g.setPile(host, st.table[1]); g.log(c.name + ' dealt a new round.');
  },
  endTurn(host, g, c) {
    const st = g.st;
    if (swimScore(st.hands[c.id]) >= 31) { g.log(c.name + ' has ' + swimScore(st.hands[c.id]) + '! Round over.'); return schwimmen.endRound(host, g); }
    advance(st);
    if (st.knocker !== null && st.order[st.turn] === st.knocker) return schwimmen.endRound(host, g);
  },
  endRound(host, g) {
    const st = g.st; const scores = {}; for (const p of st.order) scores[p] = swimScore(st.hands[p]);
    const min = Math.min(...Object.values(scores)); const losers = st.order.filter(p => scores[p] === min);
    st.reveal = Object.fromEntries(st.order.map(p => [p, st.hands[p]])); st.scores = scores; st.running = false;
    const msgs = [];
    for (const p of losers) { g.lives[p]--; msgs.push(g.pname(host, p) + (g.lives[p] === 0 ? ' is swimming now!' : g.lives[p] < 0 ? ' drowned and is out!' : ' loses a life (' + g.lives[p] + ' left)')); }
    const alive = st.order.filter(p => g.lives[p] >= 0);
    if (alive.length <= 1) { g.gameOver = true; const w = alive[0]; st.note = (w ? g.pname(host, w) + ' wins Schwimmen!' : 'Nobody survived!') + ' Press "Start round" for a new game.'; if (w) host.effect(g.table[0] + 1, g.table[1] + 1, 30); }
    else st.note = 'Lowest: ' + min + '. ' + msgs.join(' ') + ' Press "Start round" for the next round.';
    g.log(st.order.map(p => g.pname(host, p) + ': ' + scores[p]).join(', '));
  },
  action(host, g, c, m) {
    const st = g.st; if (st.order[st.turn] !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    const hand = st.hands[c.id];
    if (m.a === 'swap') { const hi = m.hand | 0, ti = m.table | 0; if (!hand[hi] || !st.table[ti]) return; [hand[hi], st.table[ti]] = [st.table[ti], hand[hi]]; st.passes = 0; g.log(c.name + ' swaps one card.'); g.setPile(host, st.table[ti]); return schwimmen.endTurn(host, g, c); }
    if (m.a === 'swapall') { [st.hands[c.id], st.table] = [st.table, hand]; st.passes = 0; g.log(c.name + ' swaps all three cards.'); g.setPile(host, st.table[1]); return schwimmen.endTurn(host, g, c); }
    if (m.a === 'pass') {
      st.passes++; g.log(c.name + ' passes.');
      if (st.passes >= st.order.length) { if (st.deck.length >= 3) { st.table = st.deck.splice(0, 3); g.log('Everybody passed – new cards on the table.'); g.setPile(host, st.table[1]); } st.passes = 0; }
      return schwimmen.endTurn(host, g, c);
    }
    if (m.a === 'knock') { if (st.knocker !== null) { host.msg(c.id, 'Somebody already knocked.'); return; } st.knocker = c.id; host.sayAt(c.x, c.y, '*knock knock*', 'yellow', c.name); g.log(c.name + ' knocks – everybody has one last turn.'); advance(st); if (st.order[st.turn] === st.knocker) schwimmen.endRound(host, g); return; }
  },
  onPlayerLeft(host, g, pid) { const st = g.st; delete st.hands[pid]; st.order = st.order.filter(p => p !== pid); if (st.order.length < 2) { st.running = false; st.note = 'Not enough players – round ended.'; } else st.turn %= st.order.length; },
  view(host, g, pid) {
    const st = g.st; const lives = g.lives || {};
    const players = g.seats.map(p => ({ id: p, name: g.pname(host, p), extra: lives[p] === undefined ? '' : lives[p] < 0 ? 'out' : lives[p] === 0 ? 'swimming' : '♥'.repeat(lives[p]), out: lives[p] < 0 }));
    if (!st) return { players };
    return { players, turn: st.running ? st.order[st.turn] : null, table: st.table, hand: st.hands[pid] || [], score: st.hands[pid] ? swimScore(st.hands[pid]) : null, knocker: st.knocker !== null ? g.pname(host, st.knocker) : null, reveal: st.reveal ? Object.entries(st.reveal).map(([p, h]) => ({ name: g.pname(host, +p), hand: h, score: st.scores[p] })) : null, deck: st.deck.length };
  },
  render(area, op, api) {
    const myTurn = op.running && op.turn === op.me;
    if (op.table) {
      const t = document.createElement('div'); t.className = 'swimtable'; t.innerHTML = '<div class="hint">Table – drag one of your cards onto a table card to swap</div>';
      const row = document.createElement('div'); row.className = 'chand';
      op.table.forEach((card, i) => { const el = frCardEl(card); dropZone(el, d => api.send({ r: 'game', g: 'schwimmen', a: 'swap', hand: d.hand, table: i }), myTurn); row.appendChild(el); });
      t.appendChild(row); area.appendChild(t);
    }
    if (op.knocker) { const k = document.createElement('div'); k.className = 'redtxt'; k.textContent = op.knocker + ' knocked – last round!'; area.appendChild(k); }
    if (op.hand && op.hand.length && op.running) {
      const h = document.createElement('div'); h.innerHTML = '<div class="hint">Your hand – ' + op.score + ' points</div>'; const row = document.createElement('div'); row.className = 'chand';
      op.hand.forEach((card, i) => { const el = frCardEl(card); draggable(el, { hand: i }, myTurn); row.appendChild(el); }); h.appendChild(row); area.appendChild(h);
    }
    if (op.reveal) { const r = document.createElement('div'); r.className = 'reveal'; for (const p of op.reveal) { const d = document.createElement('div'); d.innerHTML = '<b>' + esc(p.name) + '</b> – ' + p.score; const row = document.createElement('div'); row.className = 'chand small'; p.hand.forEach(card => row.appendChild(frCardEl(card, true))); d.appendChild(row); r.appendChild(d); } area.appendChild(r); }
  },
  buttons(op, mk) { const my = op.turn === op.me; mk('Swap all 3', 'swapall', !my); mk('Pass', 'pass', !my); mk('Knock', 'knock', !my || !!op.knocker); },
});

// =================== BLACKJACK ===================
export function bjValue(h) { let v = 0, aces = 0; for (const c of h) { if (c.r === 'A') { v += 11; aces++; } else v += ['K', 'Q', 'J', '10'].includes(c.r) ? 10 : parseInt(c.r); } while (v > 21 && aces) { v -= 10; aces--; } return v; }
export const blackjack = cardTable({
  id: 'blackjack', name: 'Blackjack', aliases: ['bj', '21'], help: 'Blackjack: get closer to 21 than the dealer, dealer stands on 17',
  emptyPile: 100660, deckItem: 100660, pileItem: card => frItem(card), min: 1, max: 6, joinRunning: false,
  onSeat(host, g, c) { g.chips = g.chips || {}; if (g.chips[c.name] === undefined) g.chips[c.name] = 100; g.bets = g.bets || {}; g.bets[c.id] = g.bets[c.id] || 10; },
  start(host, g, c) {
    g.chips = g.chips || {}; g.bets = g.bets || {};
    if (!g.shoe || g.shoe.length < 30) g.shoe = frDeck(false, 2);
    const order = g.seats.filter(p => { const n = g.pname(host, p); if (g.chips[n] === undefined) g.chips[n] = 100; if (g.chips[n] <= 0) g.chips[n] = 100; return true; });
    const hands = {}, bet = {}, done = {};
    for (const p of order) { const n = g.pname(host, p); bet[p] = Math.min(g.bets[p] || 10, g.chips[n]); g.chips[n] -= bet[p]; hands[p] = [g.shoe.shift(), g.shoe.shift()]; done[p] = bjValue(hands[p]) === 21; }
    const dealer = [g.shoe.shift(), g.shoe.shift()];
    const st = g.st = { running: true, order, hands, bet, done, dealer, turn: 0, log: [], results: null };
    while (st.turn < order.length && st.done[order[st.turn]]) st.turn++;
    g.setPile(host, dealer[0]); g.log(c.name + ' deals.');
    if (st.turn >= order.length) blackjack.dealerPlay(host, g);
  },
  next(host, g) { const st = g.st; st.turn++; while (st.turn < st.order.length && st.done[st.order[st.turn]]) st.turn++; if (st.turn >= st.order.length) blackjack.dealerPlay(host, g); },
  dealerPlay(host, g) {
    const st = g.st; const anyLive = st.order.some(p => bjValue(st.hands[p]) <= 21);
    while (anyLive && bjValue(st.dealer) < 17) st.dealer.push(g.shoe.shift());
    const dv = bjValue(st.dealer); const dbj = dv === 21 && st.dealer.length === 2; const res = {};
    for (const p of st.order) {
      const n = g.pname(host, p); const h = st.hands[p]; const v = bjValue(h); const bj = v === 21 && h.length === 2; let win = 0, txt;
      if (v > 21) { txt = 'bust'; }
      else if (bj && !dbj) { win = Math.floor(st.bet[p] * 2.5); txt = 'BLACKJACK'; }
      else if (dv > 21 || v > dv) { win = st.bet[p] * 2; txt = 'wins'; }
      else if (v === dv) { win = st.bet[p]; txt = 'push'; }
      else txt = 'loses';
      g.chips[n] += win; res[p] = txt + (win ? ' (+' + (win - st.bet[p]) + ')' : ' (−' + st.bet[p] + ')');
    }
    st.results = res; st.running = false; g.setPile(host, st.dealer[st.dealer.length - 1]);
    st.note = 'Dealer has ' + (dv > 21 ? dv + ' – bust!' : dv) + '. Press "Start round" to deal again.';
    g.log(st.order.map(p => g.pname(host, p) + ' ' + res[p]).join(', '));
  },
  action(host, g, c, m) {
    const st = g.st; if (st.order[st.turn] !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    const h = st.hands[c.id];
    if (m.a === 'hit') { h.push(g.shoe.shift()); const v = bjValue(h); g.log(c.name + ' hits (' + v + ').'); if (v >= 21) { st.done[c.id] = true; if (v > 21) host.sayAt(c.x, c.y, 'Bust!', 'red'); blackjack.next(host, g); } return; }
    if (m.a === 'stand') { st.done[c.id] = true; g.log(c.name + ' stands on ' + bjValue(h) + '.'); blackjack.next(host, g); return; }
    if (m.a === 'double') { const n = c.name; if (h.length !== 2 || g.chips[n] < st.bet[c.id]) { host.msg(c.id, 'You cannot double now.'); return; } g.chips[n] -= st.bet[c.id]; st.bet[c.id] *= 2; h.push(g.shoe.shift()); st.done[c.id] = true; g.log(c.name + ' doubles (' + bjValue(h) + ').'); blackjack.next(host, g); return; }
  },
  onPlayerLeft(host, g, pid) { const st = g.st; st.order = st.order.filter(p => p !== pid); delete st.hands[pid]; if (!st.order.length) { st.running = false; return; } if (st.turn >= st.order.length) blackjack.dealerPlay(host, g); },
  view(host, g, pid) {
    const st = g.st; const chips = g.chips || {}; const bets = g.bets || {};
    const players = g.seats.map(p => ({ id: p, name: g.pname(host, p), extra: (chips[g.pname(host, p)] ?? 100) + ' chips' }));
    const base = { players, myBet: bets[pid] || 10 };
    if (!st) return base;
    return Object.assign(base, { turn: st.running ? st.order[st.turn] : null, dealer: st.running ? [st.dealer[0], null] : st.dealer, dealerValue: st.running ? null : bjValue(st.dealer), hands: st.order.map(p => ({ id: p, name: g.pname(host, p), hand: st.hands[p], value: bjValue(st.hands[p]), bet: st.bet[p], result: st.results ? st.results[p] : '' })) });
  },
  render(area, op, api) {
    if (op.dealer) { const d = document.createElement('div'); d.innerHTML = '<div class="hint">Dealer' + (op.dealerValue != null ? ' – ' + op.dealerValue : '') + '</div>'; const row = document.createElement('div'); row.className = 'chand'; op.dealer.forEach(c => row.appendChild(frCardEl(c))); d.appendChild(row); area.appendChild(d); }
    for (const p of op.hands || []) { const d = document.createElement('div'); d.className = 'bjhand' + (p.id === op.turn ? ' turnhand' : ''); d.innerHTML = '<div class="hint"><b>' + esc(p.name) + '</b> – ' + p.value + ' · bet ' + p.bet + (p.result ? ' · <b class="gold">' + esc(p.result) + '</b>' : '') + '</div>'; const row = document.createElement('div'); row.className = 'chand small'; p.hand.forEach(c => row.appendChild(frCardEl(c, true))); d.appendChild(row); area.appendChild(d); }
    if (!op.running && op.seated) {
      const b = document.createElement('div'); b.className = 'hint'; b.innerHTML = 'Your bet: '; for (const v of [5, 10, 25, 50]) { const x = document.createElement('button'); x.textContent = v; if (v === op.myBet) x.style.boxShadow = '0 0 0 2px #e8c86a'; x.onclick = () => api.send({ r: 'game', g: 'blackjack', a: 'bet', v }); b.appendChild(x); } area.appendChild(b);
    }
  },
  buttons(op, mk) { const my = op.turn === op.me; mk('Hit', 'hit', !my); mk('Stand', 'stand', !my); mk('Double', 'double', !my); },
});
// bets are allowed between rounds
const bjAction = blackjack.onAction;
blackjack.onAction = function (host, c, m) {
  if (m.a === 'bet') { const v = [5, 10, 25, 50].includes(m.v) ? m.v : 10; blackjack.bets = blackjack.bets || {}; blackjack.bets[c.id] = v; host.msg(c.id, 'Your bet: ' + v + ' chips.'); blackjack.broadcast(host); return; }
  return bjAction(host, c, m);
};
// save/restore lives and chips
schwimmen.saveState = () => ({ lives: schwimmen.lives || {} }); schwimmen.loadState = (host, s) => { schwimmen.lives = {}; };
blackjack.keepOnMapChange = true; blackjack.saveState = () => ({ chips: blackjack.chips || {} }); blackjack.loadState = (host, s) => { blackjack.chips = s.chips || {}; };

export { cardTable, frDeck, frCardEl, esc, shuffle, SUIT };
export default [uno, maumau, schwimmen, blackjack];
