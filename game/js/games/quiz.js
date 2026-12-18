// Quiz show: questions about Tibia and the arcade games. Answer by standing on field A, B, C or D when the time runs out.
import { inRect, lever } from './common.js';

// first answer = correct (shuffled for every round)
export const QUESTIONS = [
  ['On which island do new characters traditionally start?', 'Rookgaard', 'Dawnport', 'Fibula', 'Folda'],
  ['Which level do you need to leave Rookgaard through the Oracle?', 'Level 8', 'Level 5', 'Level 10', 'Level 20'],
  ['Which company develops Tibia?', 'CipSoft', 'Blizzard', 'Ubisoft', 'Gameforge'],
  ['In which year was Tibia released?', '1997', '1999', '2001', '1995'],
  ['In which German city is CipSoft based?', 'Regensburg', 'Munich', 'Berlin', 'Hamburg'],
  ['Which king rules Thais?', 'King Tibianus', 'King Arthur', 'Emperor Kruzak', 'King Eloise'],
  ['Which city is ruled by Queen Eloise?', 'Carlin', 'Thais', 'Venore', 'Edron'],
  ['Which city is home of the dwarves?', 'Kazordoon', 'Ab\'Dendriel', 'Darashia', 'Port Hope'],
  ['Which city is home of the elves?', 'Ab\'Dendriel', 'Kazordoon', 'Carlin', 'Svargrond'],
  ['Which city is ruled by a pharaoh?', 'Ankrahmun', 'Darashia', 'Liberty Bay', 'Thais'],
  ['Which city lies on the icy islands in the north?', 'Svargrond', 'Port Hope', 'Ankrahmun', 'Venore'],
  ['Which city lies at the edge of the jungle of Tiquanda?', 'Port Hope', 'Carlin', 'Kazordoon', 'Svargrond'],
  ['Which city is known for its merchants and the swamp around it?', 'Venore', 'Carlin', 'Ab\'Dendriel', 'Ankrahmun'],
  ['How many gold coins is one platinum coin worth?', '100', '10', '1000', '50'],
  ['How many platinum coins is one crystal coin worth?', '100', '10', '1000', '500'],
  ['What is the most items one stack can hold?', '100', '50', '99', '250'],
  ['What are the spell words for "Light Healing"?', 'exura', 'exura vita', 'exori', 'utevo lux'],
  ['What does "exura vita" cast?', 'Ultimate Healing', 'Light Healing', 'Haste', 'Magic Shield'],
  ['What does "utani hur" cast?', 'Haste', 'Light', 'Invisibility', 'Strong Haste'],
  ['What does "utamo vita" cast?', 'Magic Shield', 'Ultimate Healing', 'Haste', 'Summon Creature'],
  ['What does "utevo lux" cast?', 'Light', 'Great Light', 'Magic Shield', 'Find Person'],
  ['What does "exiva" do?', 'Find a person', 'Heal you', 'Make you invisible', 'Create food'],
  ['Which spell is "exori"?', 'Berserk', 'Fierce Berserk', 'Whirlwind Throw', 'Front Sweep'],
  ['Which spell is "exevo gran mas vis"?', 'Rage of the Skies', 'Eternal Winter', 'Divine Caldera', 'Hell\'s Core'],
  ['Which spell is "exevo gran mas frigo"?', 'Eternal Winter', 'Rage of the Skies', 'Ice Wave', 'Terra Wave'],
  ['Which vocation casts "exevo mas san" (Divine Caldera)?', 'Paladin', 'Knight', 'Druid', 'Sorcerer'],
  ['Which rune is "adori vita vis"?', 'Sudden Death', 'Great Fireball', 'Explosion', 'Ultimate Healing'],
  ['Which rune is "adori gran flam"?', 'Great Fireball', 'Sudden Death', 'Fire Bomb', 'Fire Field'],
  ['What does "exani tera" do?', 'Magic Rope – climb up', 'Dig a hole', 'Teleport you home', 'Light'],
  ['What is the promotion of a Knight called?', 'Elite Knight', 'Royal Knight', 'Master Knight', 'Holy Knight'],
  ['What is the promotion of a Druid called?', 'Elder Druid', 'Master Druid', 'Royal Druid', 'High Druid'],
  ['What is the promotion of a Sorcerer called?', 'Master Sorcerer', 'Elder Sorcerer', 'Royal Sorcerer', 'Arch Sorcerer'],
  ['What is the promotion of a Paladin called?', 'Royal Paladin', 'Elite Paladin', 'Holy Paladin', 'Master Paladin'],
  ['Which skill do Paladins mainly train?', 'Distance fighting', 'Sword fighting', 'Fist fighting', 'Fishing'],
  ['Which tool do you use to climb up through a rope spot?', 'A rope', 'A shovel', 'A pick', 'A ladder'],
  ['Which tool do you use to open a hole in the ground?', 'A shovel', 'A rope', 'A machete', 'A scythe'],
  ['What do you need as bait for fishing?', 'Worms', 'Bread', 'Cheese', 'Meat'],
  ['What does "PZ" stand for?', 'Protection zone', 'Player zone', 'Party zone', 'Premium zone'],
  ['What does "PK" stand for?', 'Player killer', 'Premium key', 'Party king', 'Power knight'],
  ['Which skull do you get for too many unjustified kills?', 'Red skull', 'White skull', 'Yellow skull', 'Green skull'],
  ['Which amulet keeps you from losing items when you die?', 'Amulet of Loss', 'Stone Skin Amulet', 'Garlic Necklace', 'Elven Amulet'],
  ['Which ring makes you invisible?', 'Stealth ring', 'Time ring', 'Might ring', 'Energy ring'],
  ['Which famous evil sorcerer keeps coming back to Tibia?', 'Ferumbras', 'Gorgo', 'Tibianus', 'Eremo'],
  ['What are Morgaroth, Ghazbaran and Orshabaal?', 'Demon bosses', 'Dragon kings', 'NPC shop owners', 'Cities'],
  ['Which colour does a Dragon Lord have?', 'Red', 'Green', 'Blue', 'Black'],
  ['How long does one Tibian day last in real time?', 'One hour', 'One day', '10 minutes', 'Six hours'],
  ['How many squares does a chess board have?', '64', '81', '100', '49'],
  ['How many stones does each player have in classic Mill?', '9', '12', '7', '10'],
  ['How many columns does Connect Four have?', '7', '6', '8', '9'],
  ['Which number do you have to reach in Blackjack?', '21', '31', '17', '24'],
  ['Which number is the best hand in Schwimmen?', '31', '21', '30', '33'],
  ['How many cards does every player get at the start of UNO?', '7', '5', '8', '10'],
  ['What does a 7 do in Mau Mau?', 'The next player draws two', 'Skip the next player', 'Wish a suit', 'Reverse direction'],
  ['How many points is a Large Straight worth in Kniffel?', '40', '30', '50', '25'],
  ['How many points is a Full House worth in Kniffel?', '25', '30', '35', '20'],
  ['Which number do you need in Ludo to leave your house?', '6', '1', '5', 'Any number'],
  ['How many stones in a row win in Gomoku (Five in a Row)?', '5', '4', '6', '3'],
  ['Which is the best hand in Texas Hold\'em?', 'Royal flush', 'Four of a kind', 'Full house', 'Straight'],
  ['What beats a straight in poker?', 'A flush', 'Three of a kind', 'Two pair', 'Nothing'],
  ['How many fields does a Tic-Tac-Toe board have?', '9', '16', '6', '12'],
  ['What happens to a checkers piece that reaches the far side?', 'It becomes a king', 'It is removed', 'It goes back to start', 'Nothing'],
  ['How many players does a football team have on the field?', '11', '10', '9', '12'],
  ['What does a number in Minesweeper tell you?', 'How many mines touch this field', 'Your score', 'How many flags you have', 'The level'],
  ['How long is the biggest ship in our Battleship?', '5 fields', '4 fields', '6 fields', '3 fields'],
];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ANSWER_MS = 15000, PAUSE_MS = 5000, ROUNDS = 10;

export const quiz = {
  id: 'quiz', name: 'Quiz Show', aliases: ['quizshow', 'trivia'], actions: {}, help: 'Quiz: pull the lever in the quiz hall, then stand on field A, B, C or D before the time runs out',
  setup(host) {
    const L = host.layout.quiz; this.room = L.room; this.fields = L.fields; this.master = L.master; this.spawn = L.spawn; this.area = L.room; this.st = null;
    lever(host, L.lever[0], L.lever[1], 'quiz', 'start', 'Start a quiz (10 questions)');
    this.actions.start = (host, c) => this.start(host, c);
    this.actions.reset = (host, c) => { this.stop(host); host.msgAll('Quiz stopped' + (c ? ' by ' + c.name : '') + '.', 'green'); };
  },
  inRoom(c) { return inRect(this.room, c.x, c.y); },
  fieldOf(c) { for (const k of 'ABCD') if (inRect(this.fields[k], c.x, c.y)) return k; return null; },
  start(host, c) {
    if (this.st) { host.msg(c.id, 'A quiz is already running.'); return; }
    const pool = shuffle(QUESTIONS.map((q, i) => i)); this.used = this.used || [];
    const fresh = pool.filter(i => !this.used.includes(i)); const pick = (fresh.length >= ROUNDS ? fresh : pool).slice(0, ROUNDS);
    this.used = [...this.used, ...pick].slice(-40);
    this.st = { qs: pick, n: -1, scores: {}, names: {}, phase: 'intro', ends: Date.now() + 4000 };
    host.sayAt(this.master[0], this.master[1] + 1, 'Welcome to the Tibia Arcade Quiz! 10 questions – stand on the right field when the time is up!', 'orange');
    host.msgAll('Quiz Show started by ' + c.name + ' – come to the quiz hall!', 'green');
    this.timer = host.later(4000, () => this.next(host)); this.push(host);
  },
  stop(host) { if (this.timer) clearTimeout(this.timer); this.timer = null; this.st = null; this.push(host, true); },
  next(host) {
    const st = this.st; if (!st) return; st.n++;
    if (st.n >= st.qs.length) { this.finish(host); return; }
    const q = QUESTIONS[st.qs[st.n]]; const order = shuffle([0, 1, 2, 3]);
    st.q = { text: q[0], answers: order.map(i => q[1 + i]), correct: 'ABCD'[order.indexOf(0)] };
    st.phase = 'ask'; st.ends = Date.now() + ANSWER_MS; st.last = null;
    host.sayAt(this.master[0], this.master[1] + 1, 'Question ' + (st.n + 1) + ': ' + q[0], 'orange');
    this.push(host);
    this.timer = host.later(ANSWER_MS, () => this.resolve(host));
  },
  resolve(host) {
    const st = this.st; if (!st) return; const right = [], wrong = [];
    for (const c of host.world.creatures.values()) {
      if (!this.inRoom(c)) continue; const f = this.fieldOf(c); st.names[c.id] = c.name; if (st.scores[c.id] === undefined) st.scores[c.id] = 0;
      if (f === st.q.correct) { st.scores[c.id]++; right.push(c.name); host.effect(c.x, c.y, 14); } else if (f) { wrong.push(c.name); host.effect(c.x, c.y, 3); }
    }
    const fr = this.fields[st.q.correct]; host.effect(Math.round((fr[0] + fr[2]) / 2), Math.round((fr[1] + fr[3]) / 2), 30);
    st.phase = 'result'; st.last = { correct: st.q.correct, answer: st.q.answers['ABCD'.indexOf(st.q.correct)], right, wrong }; st.ends = Date.now() + PAUSE_MS;
    host.sayAt(this.master[0], this.master[1] + 1, 'The answer is ' + st.q.correct + ': ' + st.last.answer + '! ' + (right.length ? 'Correct: ' + right.join(', ') : 'Nobody got it.'), 'orange');
    this.push(host);
    this.timer = host.later(PAUSE_MS, () => this.next(host));
  },
  finish(host) {
    const st = this.st; const rank = Object.entries(st.scores).map(([id, s]) => ({ id: +id, n: st.names[id], s })).sort((a, b) => b.s - a.s);
    st.phase = 'over'; st.rank = rank; this.push(host);
    if (rank.length) {
      const top = rank.filter(r => r.s === rank[0].s); host.msgAll('Quiz over! ' + rank.map(r => r.n + ' ' + r.s).join(', ') + ' – winner: ' + top.map(r => r.n).join(' & ') + '!', 'green');
      for (const r of top) { const c = host.world.creatures.get(r.id); if (c) host.effect(c.x, c.y, 30); }
    } else host.msgAll('Quiz over – nobody played.', 'green');
    this.st = null; this.timer = null; this.lastRank = rank;
  },
  push(host, close) {
    const st = this.st;
    for (const c of host.world.creatures.values()) {
      const near = this.inRoom(c) || (st && st.scores[c.id] !== undefined);
      if (close || !near) { if (this.shown && this.shown.has(c.id)) { host.gameState(c.id, { g: 'quiz', close: true }); this.shown.delete(c.id); } continue; }
      this.shown = this.shown || new Set(); this.shown.add(c.id);
      const rank = st && st.rank ? st.rank : Object.entries((st && st.scores) || {}).map(([id, s]) => ({ id: +id, n: (st.names || {})[id], s })).sort((a, b) => b.s - a.s);
      host.gameState(c.id, { g: 'quiz', phase: st ? st.phase : 'over', n: st ? st.n : 0, total: ROUNDS, q: st && st.q ? { text: st.q.text, answers: st.q.answers } : null, left: st ? Math.max(0, st.ends - Date.now()) : 0, last: st ? st.last : null, rank, fields: this.fields });
    }
  },
  onStep(host, c) {
    if (!this.st) return; const was = this.shown && this.shown.has(c.id); const now = this.inRoom(c);
    if (was !== now) this.push(host);
  },
  onLeave(host, pid) { if (this.shown) this.shown.delete(pid); },
  ui: {
    update(op, api) {
      const w = api.win; if (op.close) { if (api.win.body._quiz) w.hide(); api.win.body._quiz = false; return; }
      w.show('Quiz Show'); const b = w.body; b.innerHTML = ''; b._quiz = true;
      const cols = { A: '#d22', B: '#1f4fd0', C: '#1a8a2a', D: '#8a5a2a' };
      const me = api.client.my; const myField = me ? Object.keys(op.fields).find(k => { const r = op.fields[k]; return me.x >= r[0] && me.x <= r[2] && me.y >= r[1] && me.y <= r[3]; }) : null;
      const head = document.createElement('div'); head.className = 'gold'; head.style.marginBottom = '4px';
      head.textContent = op.phase === 'intro' ? 'Get ready – the quiz starts in a moment…' : op.phase === 'over' ? 'Quiz over!' : 'Question ' + (op.n + 1) + ' / ' + op.total;
      b.appendChild(head);
      if (op.q && op.phase !== 'over') {
        const q = document.createElement('div'); q.className = 'qtext'; q.textContent = op.q.text; b.appendChild(q);
        const grid = document.createElement('div'); grid.className = 'qgrid';
        op.q.answers.forEach((a, i) => {
          const k = 'ABCD'[i]; const d = document.createElement('button'); d.className = 'qans'; d.style.background = cols[k];
          if (op.last) { if (op.last.correct === k) d.classList.add('right'); else d.classList.add('wrongans'); }
          if (myField === k) d.classList.add('mine');
          d.innerHTML = '<b>' + k + '</b> ' + a.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
          d.title = 'Walk to field ' + k; d.onclick = () => { const r = op.fields[k]; api.client.walkTo(Math.round((r[0] + r[2]) / 2), Math.round((r[1] + r[3]) / 2)); };
          grid.appendChild(d);
        });
        b.appendChild(grid);
        const t = document.createElement('div'); t.className = 'qtimer'; b.appendChild(t);
        const end = performance.now() + op.left;
        const fieldNow = () => { const m = api.client.my; return m ? Object.keys(op.fields).find(k => { const r = op.fields[k]; return m.x >= r[0] && m.x <= r[2] && m.y >= r[1] && m.y <= r[3]; }) : null; };
        const tick = () => { if (!t.isConnected) return; const mf = fieldNow(); grid.querySelectorAll('.qans').forEach((el, i) => el.classList.toggle('mine', 'ABCD'[i] === mf)); const s = Math.max(0, Math.ceil((end - performance.now()) / 1000)); t.textContent = op.phase === 'ask' ? '⏱ ' + s + ' s – you stand on: ' + (mf ? 'field ' + mf : 'nothing') : (op.last ? (op.last.right.length ? 'Correct: ' + op.last.right.join(', ') : 'Nobody got it right.') : ''); if (s > 0 || op.phase === 'ask') setTimeout(tick, 250); };
        tick();
      }
      if (op.rank && op.rank.length) { const r = document.createElement('div'); r.className = 'hint clog'; r.innerHTML = '<b>Scores</b><br>' + op.rank.map((x, i) => (i + 1) + '. ' + String(x.n).replace(/[&<>]/g, '') + ' – ' + x.s).join('<br>'); b.appendChild(r); }
      const h = document.createElement('div'); h.className = 'hint'; h.textContent = 'Click an answer to walk to its field. Only the field you stand on when the time runs out counts.'; b.appendChild(h);
    },
  },
};
export default [quiz];
