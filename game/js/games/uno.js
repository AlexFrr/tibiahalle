// UNO at the lounge table. Host keeps deck + hands, every player sees only his own hand in a window.
import { put, lever } from './common.js';
import { CUSTOM } from '../custom.js';

const COLORS = ['r', 'b', 'g', 'y'];
const CNAME = { r: 'Red', b: 'Blue', g: 'Green', y: 'Yellow', w: 'Wild' };
const CCSS = { r: '#e02424', b: '#1f6fe0', g: '#1fae3a', y: '#f2c21a', w: '#222' };
function newDeck() {
  const d = []; let id = 0;
  for (const c of COLORS) {
    d.push({ id: id++, c, v: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2']) { d.push({ id: id++, c, v }); d.push({ id: id++, c, v }); }
  }
  for (let i = 0; i < 4; i++) { d.push({ id: id++, c: 'w', v: 'wild' }); d.push({ id: id++, c: 'w', v: '+4' }); }
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
const label = v => ({ skip: '⊘', rev: '⇄', '+2': '+2', '+4': '+4', wild: '★' }[v] || v);

const game = {
  id: 'uno', name: 'UNO', aliases: ['uno'], actions: {}, help: '/uno join, /uno leave, /uno start',
  setup(host) {
    const L = host.layout.uno || {}; const t = L.table || [0, 0, 0, 0];
    this.table = t; this.spawn = L.spawn; this.area = [t[0] - 2, t[1] - 2, t[2] + 2, t[3] + 2];
    this.st = null; this.seats = [];
    const w = host.world;
    this.pileItem = put(w, t[0] + 1, t[1] + 1, CUSTOM.uno_w, { tag: { zone: 'uno', pile: true }, fix: 1 });
    this.deckItem = put(w, t[0] + 2, t[1] + 1, CUSTOM.uno_deck, { tag: { zone: 'uno', deck: true }, fix: 1 });
    lever(host, t[2] + 3, t[1], 'uno', 'reset', 'Reset UNO (new round)');
    this.actions.reset = (host, c) => { this.st = null; this.broadcast(host, 'The UNO table was reset.'); host.transform(this.pileItem.u, CUSTOM.uno_w); };
  },
  onUse(host, c, it) {
    if (!it.tag || it.tag.zone !== 'uno') { const t = this.table; const f = host.world.findItem(it.u); if (!f || f.x < t[0] || f.x > t[2] || f.y < t[1] || f.y > t[3]) return false; }
    this.join(host, c); return true;
  },
  onLeave(host, pid) { if (this.seats.includes(pid)) this.leave(host, pid, true); },
  seatName(host, pid) { const c = host.world.creatures.get(pid); return c ? c.name : '?'; },
  join(host, c) {
    if (!this.seats.includes(c.id)) {
      if (this.st && this.st.running) { this.sendState(host, c.id, 'A round is running – you can watch and join the next one.'); if (!this.watchers) this.watchers = new Set(); this.watchers.add(c.id); return; }
      if (this.seats.length >= 8) { host.msg(c.id, 'The table is full.'); return; }
      this.seats.push(c.id); host.msgAll(c.name + ' sits down at the UNO table.', 'green');
    }
    this.broadcast(host);
  },
  leave(host, pid, silent) {
    this.seats = this.seats.filter(p => p !== pid); if (this.watchers) this.watchers.delete(pid);
    host.gameState(pid, { g: 'uno', close: true });
    if (this.st && this.st.running) {
      const st = this.st; delete st.hands[pid]; st.order = st.order.filter(p => p !== pid);
      if (st.order.length < 2) { st.running = false; this.broadcast(host, 'Not enough players – round ended.'); return; }
      st.turn = st.turn % st.order.length;
    }
    if (!silent) host.msgAll(this.seatName(host, pid) + ' left the UNO table.', 'green');
    this.broadcast(host);
  },
  start(host, c) {
    if (this.seats.length < 2) { host.msg(c.id, 'You need at least 2 players at the table (right-click the table to sit down).'); return; }
    const deck = newDeck(); const hands = {};
    for (const p of this.seats) hands[p] = deck.splice(0, 7);
    let first; do { first = deck.shift(); if (first.c === 'w') deck.push(first); } while (first.c === 'w');
    this.st = { running: true, deck, discard: [first], color: first.c, order: [...this.seats], turn: 0, dir: 1, hands, drew: false, log: [] };
    if (first.v === 'rev') this.st.dir = -1;
    if (first.v === 'skip') this.st.turn = 1 % this.st.order.length;
    if (first.v === '+2') { this.draw(host, this.st.order[0], 2); this.st.turn = 1 % this.st.order.length; }
    host.transform(this.pileItem.u, CUSTOM['uno_' + this.st.color]);
    this.broadcast(host, c.name + ' started a new round!');
  },
  draw(host, pid, n) {
    const st = this.st; const got = [];
    for (let i = 0; i < n; i++) {
      if (!st.deck.length) { const top = st.discard.pop(); st.deck = st.discard; st.discard = [top]; for (let k = st.deck.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [st.deck[k], st.deck[j]] = [st.deck[j], st.deck[k]]; } }
      if (!st.deck.length) break; const card = st.deck.shift(); st.hands[pid].push(card); got.push(card);
    }
    return got;
  },
  playable(card) { const st = this.st; const top = st.discard[st.discard.length - 1]; return card.c === 'w' || card.c === st.color || card.v === top.v; },
  advance(steps = 1) { const st = this.st; const n = st.order.length; st.turn = ((st.turn + st.dir * steps) % n + n) % n; st.drew = false; },
  onAction(host, c, m) {
    const a = m.a;
    if (a === 'join') return this.join(host, c);
    if (a === 'leave') return this.leave(host, c.id);
    if (a === 'start') return this.start(host, c);
    const st = this.st; if (!st || !st.running) return;
    const turnPid = st.order[st.turn];
    if (turnPid !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    const hand = st.hands[c.id];
    if (a === 'draw') {
      if (st.drew) { host.msg(c.id, 'You already drew – play the card or pass.'); return; }
      const [card] = this.draw(host, c.id, 1); st.drew = true;
      st.log.unshift(c.name + ' draws a card.');
      if (!card || !this.playable(card)) { this.advance(); st.log[0] += ' Next player.'; }
      this.broadcast(host); return;
    }
    if (a === 'pass') { if (!st.drew) { host.msg(c.id, 'Draw a card first.'); return; } st.log.unshift(c.name + ' passes.'); this.advance(); this.broadcast(host); return; }
    if (a === 'play') {
      const idx = hand.findIndex(k => k.id === m.card); if (idx < 0) return; const card = hand[idx];
      if (!this.playable(card)) { host.msg(c.id, 'You cannot play this card.'); return; }
      if (st.drew && idx !== hand.length - 1) { host.msg(c.id, 'After drawing you can only play the drawn card.'); return; }
      if (card.c === 'w' && !COLORS.includes(m.color)) { host.msg(c.id, 'Choose a color.'); return; }
      hand.splice(idx, 1); st.discard.push(card); st.color = card.c === 'w' ? m.color : card.c;
      host.transform(this.pileItem.u, CUSTOM['uno_' + st.color]); host.effect(this.table[0] + 1, this.table[1] + 1, 13);
      let txt = c.name + ' plays ' + (card.c === 'w' ? '' : CNAME[card.c] + ' ') + label(card.v) + (card.c === 'w' ? ' and wishes ' + CNAME[st.color] : '') + '.';
      if (hand.length === 1) { host.sayAt(c.x, c.y, 'UNO!', 'yellow', c.name); txt += ' UNO!'; }
      if (!hand.length) {
        st.running = false; st.log.unshift(txt); host.sayAt(this.table[0] + 1, this.table[1], c.name + ' wins UNO!', 'green'); host.effect(this.table[0] + 1, this.table[1] + 1, 30);
        this.broadcast(host, c.name + ' wins the round! Press Start for a new one.'); return;
      }
      if (card.v === 'rev') { st.dir *= -1; if (st.order.length === 2) this.advance(); }
      if (card.v === 'skip') this.advance();
      if (card.v === '+2' || card.v === '+4') { this.advance(); const victim = st.order[st.turn]; this.draw(host, victim, card.v === '+2' ? 2 : 4); txt += ' ' + this.seatName(host, victim) + ' draws ' + card.v.slice(1) + ' and is skipped.'; }
      this.advance(); st.log.unshift(txt); this.broadcast(host);
    }
  },
  sendState(host, pid, note) {
    const st = this.st;
    const data = { g: 'uno', seated: this.seats.includes(pid), players: (st && st.running ? st.order : this.seats).map(p => ({ id: p, name: this.seatName(host, p), cards: st && st.hands[p] ? st.hands[p].length : 0 })), running: !!(st && st.running), note: note || '' };
    if (st) { data.top = st.discard[st.discard.length - 1]; data.color = st.color; data.turn = st.order[st.turn]; data.dir = st.dir; data.hand = st.hands[pid] || []; data.drew = st.drew && st.order[st.turn] === pid; data.log = st.log.slice(0, 6); data.deck = st.deck.length; }
    host.gameState(pid, data);
  },
  broadcast(host, note) { const all = new Set([...this.seats, ...(this.watchers || [])]); for (const p of all) this.sendState(host, p, note); },
  commands: { uno(host, c, args) { const a = (args[0] || 'join').toLowerCase(); game.onAction(host, c, { a: a === 'join' || a === 'start' || a === 'leave' ? a : 'join' }); } },
  // ---------- client UI ----------
  ui: {
    init(api) { this.api = api; },
    card(card, small) {
      const d = document.createElement('div'); d.className = 'unocard' + (small ? ' small' : ''); d.style.background = card.c === 'w' ? 'conic-gradient(#e02424 0 25%, #f2c21a 0 50%, #1fae3a 0 75%, #1f6fe0 0)' : CCSS[card.c];
      d.innerHTML = `<span class="tl">${label(card.v)}</span><span class="mid">${label(card.v)}</span>`; return d;
    },
    update(op, api) {
      const w = api.win; if (op.close) { w.hide(); return; }
      w.show('UNO'); const b = w.body; b.innerHTML = '';
      const me = api.client.me; const myTurn = op.running && op.turn === me;
      const head = document.createElement('div'); head.className = 'unohead';
      head.innerHTML = '<div class="unoplayers">' + op.players.map(p => `<div class="${p.id === op.turn && op.running ? 'turn' : ''}">${p.id === op.turn && op.running ? '▶ ' : ''}${p.name}${op.running ? ' – ' + p.cards + ' cards' : ''}</div>`).join('') + '</div>';
      b.appendChild(head);
      if (op.top) { const mid = document.createElement('div'); mid.className = 'unomid'; const c = this.card(op.top); mid.appendChild(c); const info = document.createElement('div'); info.innerHTML = `Color: <b style="color:${CCSS[op.color] === '#222' ? '#fff' : CCSS[op.color]}">${CNAME[op.color]}</b><br>Direction: ${op.dir === 1 ? '↻' : '↺'}<br>Deck: ${op.deck}`; mid.appendChild(info); b.appendChild(mid); }
      const note = document.createElement('div'); note.className = 'gold'; note.style.margin = '6px 0'; note.textContent = op.note || (op.running ? (myTurn ? 'Your turn!' : 'Waiting for ' + (op.players.find(p => p.id === op.turn) || {}).name + '…') : (op.seated ? 'Waiting for the round to start.' : ''));
      b.appendChild(note);
      if (op.hand && op.hand.length) {
        const hand = document.createElement('div'); hand.className = 'unohand';
        for (const card of op.hand) {
          const c = this.card(card); if (myTurn) c.classList.add('can');
          c.onclick = async () => {
            if (!myTurn) return; let color;
            if (card.c === 'w') { color = await this.pickColor(api); if (!color) return; }
            api.send({ r: 'game', g: 'uno', a: 'play', card: card.id, color });
          };
          hand.appendChild(c);
        }
        b.appendChild(hand);
      }
      const btns = document.createElement('div'); btns.className = 'btnrow';
      const mk = (t, a, dis) => { const x = document.createElement('button'); x.textContent = t; x.disabled = !!dis; x.onclick = () => api.send({ r: 'game', g: 'uno', a }); btns.appendChild(x); };
      if (!op.seated) mk('Sit down', 'join', op.running); else {
        if (!op.running) mk('Start round', 'start');
        if (op.running) { mk('Draw', 'draw', !myTurn || op.drew); mk('Pass', 'pass', !myTurn || !op.drew); }
        mk('Leave table', 'leave');
      }
      b.appendChild(btns);
      if (op.log && op.log.length) { const lg = document.createElement('div'); lg.className = 'hint'; lg.style.marginTop = '6px'; lg.innerHTML = op.log.map(l => '• ' + l).join('<br>'); b.appendChild(lg); }
    },
    pickColor(api) {
      return new Promise(res => {
        const b = api.win.body; const ov = document.createElement('div'); ov.className = 'unopick'; ov.innerHTML = '<div>Choose a color:</div>';
        for (const c of COLORS) { const x = document.createElement('button'); x.style.background = CCSS[c]; x.textContent = CNAME[c]; x.onclick = () => { ov.remove(); res(c); }; ov.appendChild(x); }
        const cancel = document.createElement('button'); cancel.textContent = 'Cancel'; cancel.onclick = () => { ov.remove(); res(null); }; ov.appendChild(cancel);
        b.appendChild(ov);
      });
    },
  },
};
export default game;
