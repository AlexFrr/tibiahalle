// Ludo („Mensch ärgere dich nicht“) – Brett von der OT-Map, 3 Figuren pro Farbe
import { put, tagZone, lever, stdReset, inRect } from './common.js';

const COL = ['r', 'b', 'g', 'y'];
const COLNAME = { r: 'Rot', b: 'Blau', g: 'Grün', y: 'Gelb' };
const COLWORD = { rot: 'r', red: 'r', blau: 'b', blue: 'b', gruen: 'g', grün: 'g', green: 'g', gelb: 'y', yellow: 'y' };
const START = { r: 0, b: 8, g: 16, y: 24 };
// Ring im Uhrzeigersinn ab Rot-Start
const RING = [[33068, 32852], [33069, 32852], [33070, 32852], [33071, 32852], [33071, 32851], [33071, 32850], [33071, 32849], [33072, 32849],
  [33073, 32849], [33073, 32850], [33073, 32851], [33073, 32852], [33074, 32852], [33075, 32852], [33076, 32852], [33076, 32853],
  [33076, 32854], [33075, 32854], [33074, 32854], [33073, 32854], [33073, 32855], [33073, 32856], [33073, 32857], [33072, 32857],
  [33071, 32857], [33071, 32856], [33071, 32855], [33071, 32854], [33070, 32854], [33069, 32854], [33068, 32854], [33068, 32853]];
const HOME = { r: [[33069, 32853], [33070, 32853], [33071, 32853]], b: [[33072, 32850], [33072, 32851], [33072, 32852]], g: [[33075, 32853], [33074, 32853], [33073, 32853]], y: [[33072, 32856], [33072, 32855], [33072, 32854]] };
const HOUSE = { r: [[33068, 32849], [33069, 32849], [33068, 32850]], b: [[33075, 32849], [33076, 32849], [33076, 32850]], g: [[33076, 32856], [33075, 32857], [33076, 32857]], y: [[33068, 32856], [33068, 32857], [33069, 32857]] };
const CENTER = [33072, 32853];
const LAST = 31 + HOME.r.length; // 34

export const SKINS = [
  { id: 'ot', name: 'OT-Figuren', ids: ids => ({ r: ids.ludo_r, b: ids.ludo_b, g: ids.ludo_g, y: ids.ludo_y }) },
  { id: 'hd', name: 'HD-Figuren', ids: () => ({ r: 100001, b: 100002, g: 100003, y: 100004 }) },
  { id: 'krone', name: 'Kronen', ids: () => ({ r: 100011, b: 100012, g: 100013, y: 100014 }) },
  { id: 'rucksack', name: 'Rucksäcke', ids: ids => ({ r: ids.bp_red, b: ids.bp_blue, g: ids.bp_green, y: ids.bp_yellow }) },
];

const game = {
  id: 'ludo', name: 'Ludo', aliases: ['mensch', 'maedn'], area: [33066, 32847, 33078, 32858], spawn: [33079, 32853],
  help: '/ludo auto an|aus, /ludo figuren <' + SKINS.map(s => s.id).join('|') + '>, /ludo farbe <rot|blau|gruen|gelb>, /ludo regeln',
  rolls: new Map(), owners: {}, busy: false,
  setup(host) {
    const w = host.world, ids = host.games._ids;
    w.settings.ludoAuto = true; w.settings.ludoSkin = 'ot';
    // Figuren & Würfel taggen
    // Deko-Stapel (100er) unter den Figuren entfernen
    for (const c of COL) for (const [x, y] of HOUSE[c]) { const t = w.tile(x, y); if (t) for (let i = t.length - 1; i >= 0; i--) if (w.attr(t[i].id).stackable) t.splice(i, 1); }
    for (const c of COL) for (const [x, y] of HOUSE[c]) { const t = w.tile(x, y); const p = t && t.find(i => i.id === ids['ludo_' + c]); if (p) p.tag = { zone: 'ludo', color: c }; }
    const t = w.tile(...CENTER); const die = t && t.find(i => i.id >= ids.die1 && i.id <= ids.die1 + 5); if (die) die.tag = { zone: 'ludo', dice: true };
    let n = 0; for (const { item } of w.itemsWhere(i => i.tag && i.tag.color)) item.tag.n = n++;
    tagZone(w, 'ludo', this.area);
    lever(host, 33078, 32850, 'ludo', 'reset', 'Ludo zurücksetzen');
    lever(host, 33078, 32856, 'ludo', 'skin', 'Figuren wechseln');
    this.actions.reset = stdReset(this);
  },
  onReset(host) { this.rolls.clear(); this.owners = {}; if (host.world.settings.ludoSkin !== 'ot') this.applySkin(host, host.world.settings.ludoSkin, true); },
  onLeave(host, pid) { for (const c of COL) if (this.owners[c] === pid) delete this.owners[c]; this.rolls.delete(pid); },
  actions: {
    skin(host, c) { const s = host.world.settings.ludoSkin; const i = SKINS.findIndex(k => k.id === s); game.applySkin(host, SKINS[(i + 1) % SKINS.length].id); },
  },
  applySkin(host, skinId, silent) {
    const sk = SKINS.find(s => s.id === skinId); if (!sk) return false;
    const map = sk.ids(host.games._ids);
    for (const { item } of host.world.itemsWhere(i => i.tag && i.tag.zone === 'ludo' && i.tag.color)) host.transform(item.u, map[item.tag.color]);
    host.emit({ t: 'setting', k: 'ludoSkin', v: skinId });
    // Grundzustand ebenfalls umstellen, damit Reset die Figuren behält
    for (const b of host.baseline.values()) for (const i of b) if (i.tag && i.tag.zone === 'ludo' && i.tag.color) i.id = map[i.tag.color];
    if (!silent) { host.msgAll('Ludo-Figuren: ' + sk.name, 'green'); host.effect(...CENTER, 13); }
    return true;
  },
  // Position einer Figur als Fortschritt: -1 Haus, 0..31 Ring, 32..34 Ziel; null = nicht auf dem Brett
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
  // Zielfeld für Figur bei Wurf r; null = nicht möglich (mit Grund)
  target(host, color, p, r) {
    if (p === null) return { err: 'Die Figur steht nicht auf einem Spielfeld.' };
    if (p === -1) { if (r !== 6) return { err: 'Raus kommst du nur mit einer 6.' }; const [x, y] = this.cellOf(color, 0); const o = this.pieceAt(host, x, y); if (o && o.tag.color === color) return { err: 'Dein Startfeld ist besetzt.' }; return { p: 0, x, y, hit: o }; }
    const np = p + r; if (np > LAST) return { err: 'So weit geht es nicht (Ziel überschritten).' };
    for (let q = Math.max(32, p + 1); q < np; q++) { const [x, y] = this.cellOf(color, q); if (this.pieceAt(host, x, y)) return { err: 'Im Ziel darf man nicht überspringen.' }; }
    const [x, y] = this.cellOf(color, np); const o = this.pieceAt(host, x, y);
    if (o && o.tag.color === color) return { err: 'Da steht schon eine eigene Figur.' };
    return { p: np, x, y, hit: o };
  },
  roll(host, c, dieItem) {
    const v = 1 + Math.floor(Math.random() * 6); const ids = host.games._ids;
    if (dieItem) host.transform(dieItem.u, ids.die1 + v - 1);
    host.effect(...CENTER, 26);
    host.later(350, () => host.sayAt(c.x, c.y, c.name + ' würfelt eine ' + v + '.'));
    this.rolls.set(c.id, { v, t: Date.now() });
    if (host.world.settings.ludoAuto) {
      const col = Object.keys(this.owners).find(k => this.owners[k] === c.id);
      if (col) {
        const opts = this.pieces(host).filter(({ item }) => item.tag.color === col).map(({ x, y, item }) => ({ item, t: this.target(host, col, this.progress(col, x, y), v) })).filter(o => !o.t.err);
        if (!opts.length) host.later(400, () => { host.msg(c.id, 'Mit der ' + v + ' kannst du nichts ziehen' + (v === 6 ? '.' : ' – nächster Spieler.'), 'white'); this.rolls.delete(c.id); });
        else if (opts.length === 1 && host.world.settings.ludoAutoSingle) host.later(500, () => this.autoMove(host, c, opts[0].item));
        else host.later(400, () => host.msg(c.id, 'Rechtsklick auf eine ' + COLNAME[col] + 'e Figur zum Ziehen (' + v + ' Felder).', 'white'));
      } else host.later(400, () => host.msg(c.id, 'Tipp: Rechtsklick auf eine Figur, dann zieht sie automatisch ' + v + ' Felder. Mit /ludo farbe <farbe> legst du deine Farbe fest.', 'white'));
    }
  },
  autoMove(host, c, item) {
    if (this.busy) return;
    const f = host.world.findItem(item.u); if (!f) return; const col = item.tag.color;
    const r = this.rolls.get(c.id);
    if (!r) { host.msg(c.id, 'Erst würfeln (Rechtsklick auf den Würfel in der Mitte).', 'white'); return; }
    if (Date.now() - r.t > 5 * 60 * 1000) { this.rolls.delete(c.id); host.msg(c.id, 'Dein Wurf ist zu alt – bitte neu würfeln.', 'white'); return; }
    const owner = this.owners[col];
    if (owner && owner !== c.id) { const o = host.world.creatures.get(owner); host.msg(c.id, COLNAME[col] + ' gehört ' + (o ? o.name : 'jemand anderem') + '.', 'red'); return; }
    const p = this.progress(col, f.x, f.y); const t = this.target(host, col, p, r.v);
    if (t.err) { host.msg(c.id, t.err, 'white'); return; }
    if (!owner) { for (const k of COL) if (this.owners[k] === c.id) delete this.owners[k]; this.owners[col] = c.id; host.msgAll(c.name + ' spielt ' + COLNAME[col] + '.', 'green'); }
    this.rolls.delete(c.id); this.busy = true;
    // Feld für Feld laufen
    const path = []; if (p === -1) path.push(this.cellOf(col, 0)); else for (let q = p + 1; q <= t.p; q++) path.push(this.cellOf(col, q));
    let i = 0;
    const stepFn = () => {
      const [x, y] = path[i]; const last = i === path.length - 1;
      if (last && t.hit) { const h = this.freeHouse(host, t.hit.tag.color); if (h) { host.effect(x, y, 3); host.moveItem(t.hit.u, h[0], h[1]); host.later(200, () => host.sayAt(x, y, 'Rausgeworfen! ' + COLNAME[t.hit.tag.color] + ' muss zurück.', 'red')); } }
      host.moveItem(item.u, x, y); i++;
      if (i < path.length) host.later(170, stepFn);
      else {
        this.busy = false;
        if (t.p >= 32) { host.effect(x, y, 30); const done = this.pieces(host).filter(e => e.item.tag.color === col).every(e => (this.progress(col, e.x, e.y) || 0) >= 32); if (done) { host.sayAt(...CENTER, COLNAME[col] + ' (' + c.name + ') hat gewonnen!', 'green'); host.effect(...CENTER, 30); } }
        if (r.v === 6) host.msg(c.id, '6 gewürfelt – du darfst nochmal!', 'green');
      }
    };
    stepFn();
  },
  onUse(host, c, it, x, y) {
    if (!it.tag || it.tag.zone !== 'ludo') return false;
    if (it.tag.dice) { this.roll(host, c, it); return true; }
    if (it.tag.color) {
      if (!host.world.settings.ludoAuto) { host.msg(c.id, 'Auto-Zug ist aus (/ludo auto an). Figuren einfach ziehen.', 'white'); return true; }
      this.autoMove(host, c, it); return true;
    }
    return false;
  },
  commands: {
    ludo(host, c, args) {
      const sub = (args[0] || '').toLowerCase();
      if (sub === 'auto') { const v = (args[1] || '').toLowerCase(); const on = v === 'an' || v === 'on' ? true : v === 'aus' || v === 'off' ? false : !host.world.settings.ludoAuto; host.emit({ t: 'setting', k: 'ludoAuto', v: on }); host.msgAll('Ludo Auto-Zug: ' + (on ? 'AN' : 'AUS'), 'green'); return; }
      if (sub === 'figuren' || sub === 'skin') { if (!args[1]) { host.msg(c.id, 'Sets: ' + SKINS.map(s => s.id + ' (' + s.name + ')').join(', '), 'blue'); return; } if (!game.applySkin(host, args[1].toLowerCase())) host.msg(c.id, 'Unbekanntes Set.', 'red'); return; }
      if (sub === 'farbe') { const col = COLWORD[(args[1] || '').toLowerCase()]; if (!col) { host.msg(c.id, '/ludo farbe rot|blau|gruen|gelb', 'red'); return; } if (game.owners[col] && game.owners[col] !== c.id) { host.msg(c.id, COLNAME[col] + ' ist schon vergeben.', 'red'); return; } for (const k of COL) if (game.owners[k] === c.id) delete game.owners[k]; game.owners[col] = c.id; host.msgAll(c.name + ' spielt ' + COLNAME[col] + '.', 'green'); return; }
      if (sub === 'einzel') { const on = !host.world.settings.ludoAutoSingle; host.emit({ t: 'setting', k: 'ludoAutoSingle', v: on }); host.msgAll('Ludo: einzige mögliche Figur automatisch ziehen: ' + (on ? 'AN' : 'AUS'), 'green'); return; }
      host.msg(c.id, 'Ludo: Rechtsklick Würfel = würfeln, Rechtsklick eigene Figur = automatisch ziehen. Raus nur mit 6, bei 6 nochmal, Gegner rauswerfen, Ziel genau treffen. ' + game.help, 'blue');
    },
  },
};
export default game;
