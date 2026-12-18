// Tibia Duel (spell duel, both choose secretly each round) and Hangman (Tibia words)
import { cardTable, esc, shuffle } from './cards.js';

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const mkEl = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html !== undefined) d.innerHTML = html; return d; };

// =================== TIBIA DUEL ===================
export const SPELLS = {
  strike: { name: 'Energy Strike', words: 'exori vis', mana: 10, dmg: [16, 24], fx: 12, icon: '⚡' },
  wave: { name: 'Fire Wave', words: 'exevo flam hur', mana: 22, dmg: [26, 36], fx: 7, icon: '🔥' },
  beam: { name: 'Great Energy Beam', words: 'exevo gran vis lux', mana: 40, dmg: [40, 55], fx: 12, icon: '💥' },
  heal: { name: 'Ultimate Healing', words: 'exura vita', mana: 30, heal: [35, 45], fx: 13, icon: '✚' },
  shield: { name: 'Magic Shield', words: 'utamo vita', mana: 15, fx: 13, icon: '🛡', desc: 'blocks 75% of the damage this round (not twice in a row)' },
  haste: { name: 'Haste', words: 'utani hur', mana: 10, fx: 15, icon: '👟', desc: '50% chance to dodge every attack this round' },
  potion: { name: 'Mana Potion', words: 'Aaaah...', mana: 0, gain: 40, fx: 15, icon: '🧪', desc: '+40 mana' },
};
const MAXHP = 100, MAXMANA = 100;
export function resolveRound(a, b, pa, pb) { // a/b: {hp, mana, lastShield}; pa/pb: spell keys → log lines
  const log = [];
  const sh = (p, s) => s === 'shield'; const dodge = s => s === 'haste' && Math.random() < 0.5;
  const out = [[a, pa, b, pb], [b, pb, a, pa]].map(([me, my, foe, fs]) => { const S = SPELLS[my]; const r = { dmg: 0, heal: 0, gain: 0 }; if (S.dmg) r.dmg = rnd(...S.dmg); if (S.heal) r.heal = rnd(...S.heal); if (S.gain) r.gain = S.gain; return r; });
  const dodA = dodge(pa), dodB = dodge(pb);
  let toB = out[0].dmg, toA = out[1].dmg;
  if (sh(b, pb)) toB = Math.round(toB * 0.25); if (sh(a, pa)) toA = Math.round(toA * 0.25);
  if (dodB && toB) { log.push('B dodged'); toB = 0; } if (dodA && toA) { log.push('A dodged'); toA = 0; }
  a.mana -= SPELLS[pa].mana; b.mana -= SPELLS[pb].mana;
  a.hp = Math.max(0, a.hp - toA); b.hp = Math.max(0, b.hp - toB);
  if (a.hp > 0) a.hp = Math.min(MAXHP, a.hp + out[0].heal); if (b.hp > 0) b.hp = Math.min(MAXHP, b.hp + out[1].heal);
  a.mana = Math.min(MAXMANA, a.mana + out[0].gain + 8); b.mana = Math.min(MAXMANA, b.mana + out[1].gain + 8);
  a.lastShield = pa === 'shield'; b.lastShield = pb === 'shield';
  return { toA, toB, healA: out[0].heal, healB: out[1].heal, dodA, dodB };
}
export const duel = cardTable({
  id: 'duel', name: 'Tibia Duel', aliases: ['spellduel', 'duell'], help: 'Tibia Duel: 2 players (or you vs. a bot). Every round both pick a spell secretly, then both are cast at once. Bring the other one to 0 HP!',
  emptyPile: 100660, deckItem: 100660, pileItem: () => 100660, min: 2, max: 2,
  turnOf(g) { const st = g.st; return st.order.find(p => !st.pick[p]) ?? null; },
  start(host, g, c) {
    const [a, b] = g.seats; const sp = (host.layout.duel || {}).spots || [];
    g.st = { running: true, order: [a, b], f: { [a]: { hp: MAXHP, mana: 60 }, [b]: { hp: MAXHP, mana: 60 } }, pick: {}, round: 1, log: [] };
    [a, b].forEach((p, i) => { if (p >= 0 && sp[i]) host.teleport(p, sp[i][0], sp[i][1]); });
    g.log(g.pname(host, a) + ' vs. ' + g.pname(host, b) + ' – fight!'); host.msgAll('Tibia Duel: ' + g.pname(host, a) + ' vs. ' + g.pname(host, b) + '!', 'green');
  },
  posOf(host, g, p, i) { const c = p >= 0 && host.world.creatures.get(p); if (c) return [c.x, c.y]; const sp = (host.layout.duel || {}).spots || [[g.table[0], g.table[1]]]; return sp[i] || sp[0]; },
  action(host, g, c, m) {
    const st = g.st; if (m.a !== 'cast') return; const S = SPELLS[m.spell]; if (!S) return; const f = st.f[c.id];
    if (st.pick[c.id]) { host.msg(c.id, 'You already chose this round.'); return; }
    if (f.mana < S.mana) { host.msg(c.id, 'Not enough mana.'); return; }
    if (m.spell === 'shield' && f.lastShield) { host.msg(c.id, 'You cannot use Magic Shield twice in a row.'); return; }
    st.pick[c.id] = m.spell;
    if (st.order.every(p => st.pick[p])) duel.resolve(host, g);
  },
  resolve(host, g) {
    const st = g.st; const [a, b] = st.order; const pa = st.pick[a], pb = st.pick[b];
    const r = resolveRound(st.f[a], st.f[b], pa, pb); const P = [duel.posOf(host, g, a, 0), duel.posOf(host, g, b, 1)];
    [[a, pa, 0, 1, r.toB, r.healA, r.dodB], [b, pb, 1, 0, r.toA, r.healB, r.dodA]].forEach(([p, s, me, foe, dmg, heal, foeDodged], k) => {
      const S = SPELLS[s]; host.later(k * 450, () => {
        host.sayAt(P[me][0], P[me][1], S.words, 'orange');
        if (S.dmg) { host.effect(P[foe][0], P[foe][1], foeDodged ? 3 : S.fx); host.sayAt(P[foe][0], P[foe][1], foeDodged ? 'dodged!' : '-' + dmg, foeDodged ? 'white' : 'red'); }
        else host.effect(P[me][0], P[me][1], S.fx);
        if (heal) host.sayAt(P[me][0], P[me][1], '+' + heal, 'green');
      });
    });
    const nm = p => g.pname(host, p);
    g.log('Round ' + st.round + ': ' + nm(a) + ' – ' + SPELLS[pa].name + (r.toB ? ' (' + r.toB + ')' : '') + ', ' + nm(b) + ' – ' + SPELLS[pb].name + (r.toA ? ' (' + r.toA + ')' : '') + '.');
    st.last = { [a]: pa, [b]: pb }; st.pick = {}; st.round++;
    const da = st.f[a].hp <= 0, db = st.f[b].hp <= 0;
    if (da || db) {
      st.running = false; const w = da && db ? null : da ? b : a;
      st.note = w === null ? 'Both fell – a draw!' : nm(w) + ' wins the duel!'; host.later(900, () => { host.msgAll('Tibia Duel: ' + st.note, 'green'); const wp = w !== null && duel.posOf(host, g, w, w === a ? 0 : 1); if (wp) host.effect(wp[0], wp[1], 30); });
    }
  },
  botMove(host, g, c) {
    const st = g.st; const f = st.f[c.id]; const foe = st.f[st.order.find(p => p !== c.id)]; const can = s => f.mana >= SPELLS[s].mana && !(s === 'shield' && f.lastShield);
    let s;
    if (foe.hp <= 24 && can('strike')) s = 'strike';
    else if (f.hp < 45 && can('heal') && Math.random() < 0.7) s = 'heal';
    else if (can('beam') && Math.random() < 0.55) s = 'beam';
    else if (f.mana < 22) s = can('shield') && Math.random() < 0.3 ? 'shield' : 'potion';
    else s = ['wave', 'strike', 'haste', 'shield', 'wave'][rnd(0, 4)];
    if (!can(s)) s = 'potion';
    duel.action(host, g, c, { a: 'cast', spell: s });
  },
  onPlayerLeft(host, g, pid) { g.st.running = false; g.st.note = g.pname(host, pid) + ' left – duel over.'; },
  view(host, g, pid) {
    const st = g.st; if (!st) return {};
    return { note: st.running ? (st.note || 'Round ' + st.round) : st.note, fighters: st.order.map(p => ({ id: p, name: g.pname(host, p), ...st.f[p], picked: !!st.pick[p], last: st.last ? st.last[p] : null })), myPick: st.pick[pid] || null, round: st.round, turn: null, me: pid, player: st.order.includes(pid) };
  },
  render(area, op, api) {
    if (!op.fighters) return;
    const row = mkEl('duelrow');
    for (const f of op.fighters) {
      const d = mkEl('duelf' + (f.id === op.me ? ' mine' : ''));
      d.innerHTML = `<b>${esc(f.name)}</b>${f.picked && op.running ? ' <span class="hint">(ready)</span>' : ''}<div class="bar hp"><i style="width:${f.hp}%"></i><span>${f.hp} HP</span></div><div class="bar mp"><i style="width:${f.mana}%"></i><span>${f.mana} mana</span></div>` + (f.last ? `<div class="hint">last: ${SPELLS[f.last].icon} ${SPELLS[f.last].name}</div>` : '');
      row.appendChild(d);
    }
    area.appendChild(row);
    if (op.running && op.seated) {
      const me = op.fighters.find(f => f.id === op.me); const sp = mkEl('duelspells');
      for (const [k, S] of Object.entries(SPELLS)) {
        const b = document.createElement('button'); b.className = 'spellbtn' + (op.myPick === k ? ' sel' : '');
        b.innerHTML = `<span class="ic">${S.icon}</span> <b>${S.name}</b><br><i>${S.words}</i><br><span class="hint">${S.dmg ? S.dmg[0] + '–' + S.dmg[1] + ' dmg' : S.heal ? '+' + S.heal[0] + '–' + S.heal[1] + ' HP' : S.desc} · ${S.mana} mana</span>`;
        b.disabled = !!op.myPick || me.mana < S.mana || (k === 'shield' && me.lastShield);
        b.onclick = () => api.send({ r: 'game', g: 'duel', a: 'cast', spell: k }); sp.appendChild(b);
      }
      area.appendChild(sp);
      area.appendChild(mkEl('hint', op.myPick ? 'Waiting for your opponent…' : 'Round ' + op.round + ': choose your spell. Both spells are cast at the same time. Every round you regain 8 mana.'));
    }
  },
});

// =================== HANGMAN ===================
export const WORDS = ['thais', 'carlin', 'venore', 'kazordoon', 'ab\'dendriel', 'ankrahmun', 'darashia', 'port hope', 'liberty bay', 'svargrond', 'edron', 'yalahar', 'rookgaard', 'farmine', 'roshamuul',
  'ferumbras', 'demon', 'dragon lord', 'rotworm', 'cyclops', 'minotaur', 'orc warlord', 'behemoth', 'hydra', 'warlock', 'giant spider', 'necromancer', 'vampire', 'bonelord', 'frost dragon', 'hero', 'black knight', 'banshee', 'serpent spawn', 'nightmare',
  'knight', 'paladin', 'sorcerer', 'druid', 'elite knight', 'royal paladin', 'master sorcerer', 'elder druid',
  'exura vita', 'utani hur', 'utamo vita', 'exevo gran mas vis', 'adori vita vis', 'sudden death', 'magic wall', 'great fireball', 'ultimate healing', 'light healing',
  'crystal coin', 'platinum coin', 'gold coin', 'magic plate armor', 'golden armor', 'demon helmet', 'boots of haste', 'stealth ring', 'amulet of loss', 'mana potion', 'health potion', 'backpack', 'rope', 'shovel', 'fishing rod', 'machete',
  'giant sword', 'fire axe', 'blessed shield', 'crown armor', 'dragon scale mail', 'soft boots', 'golden legs', 'mastermind shield', 'thunder hammer',
  'temple', 'depot', 'protection zone', 'red skull', 'level up', 'oracle', 'king tibianus', 'queen eloise', 'cipsoft', 'tibia arcade', 'blackjack', 'connect four', 'battleship', 'prop hunt'];
const MAXWRONG = 8;
export const hangman = cardTable({
  id: 'hangman', name: 'Hangman', aliases: ['galgen', 'galgenraten'], help: 'Hangman: guess the Tibia word letter by letter. Right letter = point and guess again, wrong letter = next player. 8 mistakes and the man hangs!',
  emptyPile: 100660, deckItem: 100660, pileItem: () => 100660, min: 1, max: 6,
  turnOf(g) { return g.st.order[g.st.turn]; },
  start(host, g, c) {
    const custom = g.customWord && g.customWord.by !== undefined && g.seats.includes(g.customWord.by) ? g.customWord : null; g.customWord = null;
    const word = custom ? custom.word : WORDS[rnd(0, WORDS.length - 1)];
    const order = g.seats.filter(p => !custom || p !== custom.by); if (!order.length) { host.msg(c.id, 'Somebody else has to guess.'); g.st = null; return; }
    g.st = { running: true, word, order: shuffle([...order]), turn: 0, used: [], wrong: 0, pts: {}, by: custom ? custom.by : null, log: [] };
    g.log(custom ? g.pname(host, custom.by) + ' chose a word.' : 'A random Tibia word was chosen.');
  },
  masked(st) { return [...st.word].map(ch => /[a-z]/.test(ch) && !st.used.includes(ch) ? '_' : ch).join(''); },
  finish(host, g, winner, text) { const st = g.st; st.running = false; st.note = text + ' The word was: ' + st.word.toUpperCase(); if (winner !== null && winner !== undefined) { const cc = host.world.creatures.get(winner); if (cc) host.effect(cc.x, cc.y, 30); } },
  action(host, g, c, m) {
    const st = g.st; if (st.order[st.turn] !== c.id) { host.msg(c.id, 'It is not your turn.'); return; }
    const nxt = () => { st.turn = (st.turn + 1) % st.order.length; };
    if (m.a === 'letter') {
      const ch = String(m.ch || '').toLowerCase(); if (!/^[a-z]$/.test(ch) || st.used.includes(ch)) return; st.used.push(ch);
      const n = [...st.word].filter(x => x === ch).length;
      if (n) { st.pts[c.id] = (st.pts[c.id] || 0) + n; g.log(c.name + ': ' + ch.toUpperCase() + ' ✓ (' + n + ')'); if (!hangman.masked(st).includes('_')) { st.pts[c.id] += 3; hangman.finish(host, g, c.id, c.name + ' completed the word!'); } }
      else { st.wrong++; g.log(c.name + ': ' + ch.toUpperCase() + ' ✗'); if (st.wrong >= MAXWRONG) { if (st.by !== null) st.pts[st.by] = (st.pts[st.by] || 0) + 5; hangman.finish(host, g, st.by, 'Hanged!'); } else nxt(); }
      return;
    }
    if (m.a === 'solve') {
      const guess = String(m.word || '').toLowerCase().trim(); if (!guess) return;
      if (guess === st.word) { st.pts[c.id] = (st.pts[c.id] || 0) + 5 + hangman.masked(st).split('_').length - 1; hangman.finish(host, g, c.id, c.name + ' solved it!'); }
      else { st.wrong = Math.min(MAXWRONG, st.wrong + 2); g.log(c.name + ' guessed "' + guess + '" – wrong (+2 mistakes).'); if (st.wrong >= MAXWRONG) hangman.finish(host, g, st.by, 'Hanged!'); else nxt(); }
    }
  },
  onPlayerLeft(host, g, pid) { const st = g.st; const cur = st.order[st.turn]; st.order = st.order.filter(p => p !== pid); if (!st.order.length) { st.running = false; return; } st.turn = Math.max(0, st.order.indexOf(cur)) % st.order.length; },
  view(host, g, pid) {
    const st = g.st; const custom = g.customWord && g.customWord.by === pid;
    const base = { customSet: !!(g.customWord), customMine: custom };
    if (!st) return base;
    return Object.assign(base, { turn: st.running ? st.order[st.turn] : null, masked: st.running && st.by !== pid ? hangman.masked(st) : st.word, used: st.used, wrong: st.wrong, setter: st.by !== null ? g.pname(host, st.by) : null, iAmSetter: st.by === pid,
      players: g.seats.map(p => ({ id: p, name: g.pname(host, p), extra: (st.pts[p] || 0) + ' pts' + (p === st.by ? ' (word)' : '') })) });
  },
  render(area, op, api) {
    const send = m => api.send({ r: 'game', g: 'hangman', ...m });
    if (op.masked !== undefined) {
      const wrap = mkEl('hmwrap');
      const w = op.wrong || 0; const parts = ['<line x1="10" y1="110" x2="70" y2="110"/>', '<line x1="25" y1="110" x2="25" y2="10"/>', '<line x1="25" y1="10" x2="70" y2="10"/>', '<line x1="70" y1="10" x2="70" y2="25"/>', '<circle cx="70" cy="34" r="9"/>', '<line x1="70" y1="43" x2="70" y2="72"/>', '<line x1="70" y1="50" x2="58" y2="62"/><line x1="70" y1="50" x2="82" y2="62"/>', '<line x1="70" y1="72" x2="60" y2="92"/><line x1="70" y1="72" x2="80" y2="92"/>'];
      wrap.appendChild(mkEl('hmpic', `<svg viewBox="0 0 100 120" width="110" height="130" stroke="#e8c86a" stroke-width="3" fill="none" stroke-linecap="round">${parts.slice(0, w).join('')}</svg><div class="hint">${w}/${MAXWRONG} mistakes</div>`));
      wrap.appendChild(mkEl('hmword', [...op.masked].map(ch => ch === ' ' ? '<span class="gap"></span>' : `<span>${ch === '_' ? '&nbsp;' : esc(ch.toUpperCase())}</span>`).join('')));
      area.appendChild(wrap);
      const my = op.running && op.turn === op.me;
      if (op.running && !op.iAmSetter) {
        const kb = mkEl('hmkeys'); for (const ch of 'abcdefghijklmnopqrstuvwxyz') { const b = document.createElement('button'); b.textContent = ch.toUpperCase(); b.disabled = !my || op.used.includes(ch); b.onclick = () => send({ a: 'letter', ch }); kb.appendChild(b); } area.appendChild(kb);
        if (my) { const r = mkEl('btnrow'); const inp = document.createElement('input'); inp.placeholder = 'Solve: type the whole word'; inp.className = 'hmin'; inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') send({ a: 'solve', word: inp.value }); }); const b = document.createElement('button'); b.textContent = 'Solve'; b.onclick = () => send({ a: 'solve', word: inp.value }); r.appendChild(inp); r.appendChild(b); area.appendChild(r); }
      }
      if (op.iAmSetter && op.running) area.appendChild(mkEl('hint', 'You chose this word – watch the others guess.'));
    }
    if (!op.running && op.seated) {
      const r = mkEl('btnrow'); const inp = document.createElement('input'); inp.placeholder = op.customMine ? 'Your word is set ✓' : 'Optional: your own secret word'; inp.type = 'password'; inp.className = 'hmin'; inp.addEventListener('keydown', e => e.stopPropagation());
      const b = document.createElement('button'); b.textContent = 'Use my word'; b.onclick = () => { if (inp.value.trim()) send({ a: 'setword', word: inp.value }); };
      r.appendChild(inp); r.appendChild(b); area.appendChild(r);
      area.appendChild(mkEl('hint', op.customSet ? 'A player has chosen a secret word for the next round.' : 'Without your own word a random Tibia word is used.'));
    }
  },
});
const hmAction = hangman.onAction;
hangman.onAction = function (host, c, m) {
  if (m.a === 'setword') {
    if (hangman.st && hangman.st.running) { host.msg(c.id, 'Wait until the round is over.'); return; }
    if (!hangman.seats.includes(c.id)) { host.msg(c.id, 'Sit down first.'); return; }
    const w = String(m.word || '').toLowerCase().replace(/[^a-zäöüß' -]/g, '').replace(/[äöüß]/g, ch => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }[ch])).trim().slice(0, 30);
    if (w.replace(/[^a-z]/g, '').length < 3) { host.msg(c.id, 'The word needs at least 3 letters.'); return; }
    hangman.customWord = { by: c.id, word: w }; host.msg(c.id, 'Your word is set. Press "Start round".', 'green'); hangman.broadcast(host); return;
  }
  return hmAction(host, c, m);
};

// =================== ROCK PAPER SCISSORS ===================
const RPS = { rock: { icon: '✊', name: 'Rock', beats: 'scissors' }, paper: { icon: '✋', name: 'Paper', beats: 'rock' }, scissors: { icon: '✌️', name: 'Scissors', beats: 'paper' } };
const RPS_WIN = 3;
export const rps = cardTable({
  id: 'rps', name: 'Rock Paper Scissors', aliases: ['rockpaperscissors', 'schnickschnackschnuck', 'ssp'], help: 'Rock Paper Scissors: 2 players (or you vs. a bot). Both pick secretly, then it is revealed. Rock beats scissors, scissors beat paper, paper beats rock. First to 3 wins!',
  emptyPile: 100660, deckItem: 100660, pileItem: () => 100660, min: 2, max: 2,
  turnOf(g) { const st = g.st; return st.order.find(p => !st.pick[p]) ?? null; },
  start(host, g, c) { const [a, b] = g.seats; g.st = { running: true, order: [a, b], pts: { [a]: 0, [b]: 0 }, pick: {}, round: 1, log: [], hist: [] }; g.log(g.pname(host, a) + ' vs. ' + g.pname(host, b) + ' – first to ' + RPS_WIN + '!'); },
  action(host, g, c, m) {
    const st = g.st; if (m.a !== 'pick' || !RPS[m.pick]) return; if (st.pick[c.id]) { host.msg(c.id, 'You already chose.'); return; }
    st.pick[c.id] = m.pick; if (st.order.every(p => st.pick[p])) rps.resolve(host, g);
  },
  resolve(host, g) {
    const st = g.st; const [a, b] = st.order; const pa = st.pick[a], pb = st.pick[b]; const nm = p => g.pname(host, p);
    const w = pa === pb ? null : RPS[pa].beats === pb ? a : b; if (w !== null) st.pts[w]++;
    const [tx, ty] = [g.table[0] + 1, g.table[1] + 1];
    host.sayAt(tx, ty, nm(a) + ': ' + RPS[pa].name + '  vs.  ' + nm(b) + ': ' + RPS[pb].name, 'orange');
    host.later(500, () => host.sayAt(tx, ty + 1, w === null ? 'Draw!' : nm(w) + ' gets the point!', w === null ? 'white' : 'green'));
    g.log('Round ' + st.round + ': ' + RPS[pa].icon + ' ' + nm(a) + ' – ' + nm(b) + ' ' + RPS[pb].icon + ' → ' + (w === null ? 'draw' : nm(w)));
    st.last = { [a]: pa, [b]: pb, w }; st.pick = {}; st.round++;
    if (w !== null && st.pts[w] >= RPS_WIN) { st.running = false; st.note = nm(w) + ' wins ' + st.pts[w] + ':' + st.pts[w === a ? b : a] + '!'; host.later(900, () => { host.msgAll('Rock Paper Scissors: ' + st.note, 'green'); const cc = w >= 0 && host.world.creatures.get(w); if (cc) host.effect(cc.x, cc.y, 30); }); }
  },
  botMove(host, g, c) {
    const st = g.st; const foe = st.order.find(p => p !== c.id); const prev = st.last && st.last[foe]; const keys = Object.keys(RPS);
    // a little "psychology": people often repeat a winning move – counter it sometimes
    let k = keys[rnd(0, 2)]; if (prev && st.last.w === foe && Math.random() < 0.4) k = keys.find(x => RPS[x].beats === prev);
    rps.action(host, g, c, { a: 'pick', pick: k });
  },
  onPlayerLeft(host, g, pid) { g.st.running = false; g.st.note = g.pname(host, pid) + ' left – game over.'; },
  view(host, g, pid) {
    const st = g.st; if (!st) return {};
    return { note: st.running ? 'Round ' + st.round + ' – first to ' + RPS_WIN : st.note, ps: st.order.map(p => ({ id: p, name: g.pname(host, p), pts: st.pts[p], picked: !!st.pick[p], last: st.last ? st.last[p] : null })), myPick: st.pick[pid] || null, lastW: st.last ? st.last.w : undefined, round: st.round };
  },
  render(area, op, api) {
    if (!op.ps) return;
    const row = mkEl('duelrow');
    for (const f of op.ps) {
      const d = mkEl('duelf rpsf' + (f.id === op.me ? ' mine' : '') + (op.lastW === f.id ? ' won' : ''));
      d.innerHTML = `<b>${esc(f.name)}</b> <span class="rpspts">${f.pts}</span>${f.picked && op.running ? ' <span class="hint">(ready)</span>' : ''}<div class="rpsbig">${f.last ? RPS[f.last].icon : '❔'}</div>`;
      row.appendChild(d);
    }
    area.appendChild(row);
    if (op.running && op.seated) {
      const sp = mkEl('rpsbtns');
      for (const [k, S] of Object.entries(RPS)) { const b = document.createElement('button'); b.className = 'rpsbtn' + (op.myPick === k ? ' sel' : ''); b.innerHTML = `<span>${S.icon}</span><br>${S.name}`; b.disabled = !!op.myPick; b.onclick = () => api.send({ r: 'game', g: 'rps', a: 'pick', pick: k }); sp.appendChild(b); }
      area.appendChild(sp);
      area.appendChild(mkEl('hint', op.myPick ? 'Waiting for your opponent…' : 'Choose! Rock beats scissors, scissors beat paper, paper beats rock.'));
    }
  },
});
export default [duel, hangman, rps];
