// Prop Hunt: hiders turn into furniture, seekers have to find them.
import { inRect, lever } from './common.js';

const HIDE_MS = 30000, SEEK_MS = 180000, SEEKER_HP = 5;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const prophunt = {
  id: 'prophunt', name: 'Prop Hunt', aliases: ['verstecken', 'hide', 'hideandseek', 'props'], actions: {}, help: 'Prop Hunt: hiders right-click furniture in the house to turn into it, seekers right-click suspicious objects. Wrong guesses cost HP',
  setup(host) {
    const L = host.layout.prophunt; this.L = L; this.house = L.house; this.spawn = L.spawn; this.area = L.house; this.run = null;
    lever(host, L.lever[0], L.lever[1], 'prophunt', 'start', 'Start Prop Hunt');
    this.actions.start = (host, c) => this.start(host, c);
    this.actions.reset = (host) => this.end(host, 'Prop Hunt was stopped.');
  },
  inHouse(c) { return inRect(this.house, c.x, c.y); },
  start(host, c) {
    if (this.run) { host.msg(c.id, 'A round is running.'); return; }
    const lob = this.L.lobby; const ps = [...host.world.creatures.values()].filter(p => inRect(lob, p.x, p.y) || this.inHouse(p) || Math.max(Math.abs(p.x - this.spawn[0]), Math.abs(p.y - this.spawn[1])) <= 6);
    if (ps.length < 2) { host.msg(c.id, 'You need at least 2 players near the house.'); return; }
    shuffle(ps); const nSeek = Math.max(1, Math.round(ps.length / 4));
    const r = this.run = { phase: 'hide', seekers: new Set(ps.slice(0, nSeek).map(p => p.id)), hiders: new Set(ps.slice(nSeek).map(p => p.id)), found: [], orig: {}, hp: {}, cool: {}, t0: Date.now() };
    for (const p of ps) r.orig[p.id] = p.outfit;
    const [cx0, cy0, cx1, cy1] = this.L.cage;
    for (const id of r.seekers) { host.teleport(id, cx0 + 1 + Math.floor(Math.random() * (cx1 - cx0 - 1)), cy0 + 1); r.hp[id] = SEEKER_HP; host.msg(id, 'You are a SEEKER! Wait 30 seconds, then find the hidden players: right-click objects that look wrong. Wrong guesses cost HP.', 'orange'); }
    for (const id of r.hiders) { host.teleport(id, this.L.entry[0], this.L.entry[1] + 1); host.msg(id, 'You are a HIDER! You have 30 seconds: right-click any furniture in the house to turn into it, then stand still somewhere it fits.', 'orange'); }
    host.msgAll('Prop Hunt: seekers ' + this.names(host, r.seekers) + ' vs. hiders ' + this.names(host, r.hiders) + '. Hiding time: 30 s!', 'green');
    r.timer = host.later(HIDE_MS, () => this.seek(host));
    r.warn = host.later(HIDE_MS - 10000, () => { for (const id of r.hiders) host.msg(id, '10 seconds left to hide!', 'orange'); });
  },
  names(host, set) { return [...set].map(id => (host.world.creatures.get(id) || {}).name).filter(Boolean).join(', ') || '–'; },
  seek(host) {
    const r = this.run; if (!r) return; r.phase = 'seek'; r.end = Date.now() + SEEK_MS;
    for (const id of r.seekers) host.teleport(id, this.L.entry[0], this.L.entry[1] + 1);
    for (const id of r.hiders) { const c = host.world.creatures.get(id); if (c && !(c.outfit && c.outfit.item)) host.msg(id, 'You are not disguised – run and hide!', 'red'); }
    host.msgAll('Prop Hunt: the seekers are coming! 3 minutes to find ' + r.hiders.size + ' hider' + (r.hiders.size === 1 ? '' : 's') + '.', 'green');
    r.timer = host.later(SEEK_MS, () => this.end(host, 'Time is up – the hiders win! Survivors: ' + this.names(host, r.hiders) + '.'));
    r.tick = setInterval(() => { if (!this.run) return; const left = Math.ceil((r.end - Date.now()) / 1000); if (left === 60 || left === 30 || left === 10) host.msgAll('Prop Hunt: ' + left + ' seconds left, ' + r.hiders.size + ' hidden.', 'orange'); }, 1000);
  },
  disguise(host, c, it) {
    const r = this.run; if (r.cool[c.id] && Date.now() < r.cool[c.id]) { host.msg(c.id, 'Wait a moment before changing again.'); return; }
    r.cool[c.id] = Date.now() + 3000;
    host.setOutfit(c.id, { ...r.orig[c.id], item: it.id }); host.effect(c.x, c.y, 3); host.msg(c.id, 'You are disguised now. Hold still – moving objects look suspicious!', 'green');
  },
  onUse(host, c, it, x, y) {
    const r = this.run; if (!r || !it || !it.prop || !inRect(this.house, x, y)) return false;
    if (r.hiders.has(c.id)) { this.disguise(host, c, it); return true; }
    if (r.seekers.has(c.id)) {
      if (r.phase !== 'seek') return true;
      r.hp[c.id]--; host.effect(x, y, 3); host.sayAt(x, y, 'Just furniture!', 'white');
      if (r.hp[c.id] <= 0) { r.hp[c.id] = SEEKER_HP; host.setFlag(c.id, 'frozen', true); host.msg(c.id, 'Too many wrong guesses – you are stunned for 6 seconds!', 'red'); host.effect(c.x, c.y, 13); host.later(6000, () => { if (host.world.creatures.get(c.id)) host.setFlag(c.id, 'frozen', null); }); }
      else host.msg(c.id, 'Wrong! HP: ' + r.hp[c.id] + '/' + SEEKER_HP, 'red');
      return true;
    }
    return false;
  },
  onUseCreature(host, c, o) {
    const r = this.run; if (!r || r.phase !== 'seek' || !r.seekers.has(c.id) || !r.hiders.has(o.id)) return false;
    this.found(host, c, o); return true;
  },
  onBump(host, c, nx, ny) {
    const r = this.run; if (!r || r.phase !== 'seek' || !r.seekers.has(c.id)) return false;
    const o = host.world.creatureAt(nx, ny, c.id); if (o && r.hiders.has(o.id) && !(o.outfit && o.outfit.item)) { this.found(host, c, o); return true; }
    return false;
  },
  found(host, c, o) {
    const r = this.run; r.hiders.delete(o.id); r.seekers.add(o.id); r.hp[o.id] = SEEKER_HP; r.found.push([o.name, c.name]);
    host.setOutfit(o.id, r.orig[o.id]); host.effect(o.x, o.y, 14); host.sayAt(o.x, o.y, c.name + ' found ' + o.name + '!', 'red');
    host.msg(o.id, 'You were found – now you are a seeker too!', 'orange');
    if (!r.hiders.size) this.end(host, 'All hiders found – the seekers win!');
  },
  onOutfit(host, c) { const r = this.run; if (r && (r.hiders.has(c.id) || r.seekers.has(c.id))) { host.msg(c.id, 'You cannot change your outfit during Prop Hunt.'); return true; } return false; },
  canStep(host, c, x, y) { const r = this.run; if (r && r.phase === 'hide' && r.hiders.has(c.id) && !inRect(this.house, x, y)) { host.msg(c.id, 'Stay in the house!'); return false; } return true; },
  end(host, text) {
    const r = this.run; if (!r) return; clearTimeout(r.timer); clearTimeout(r.warn); clearInterval(r.tick); this.run = null;
    for (const id of [...r.seekers, ...r.hiders]) { const c = host.world.creatures.get(id); if (!c) continue; if (c.frozen) host.setFlag(id, 'frozen', null); if (c.outfit && c.outfit.item) host.setOutfit(id, r.orig[id]); host.teleport(id, this.spawn[0], this.spawn[1]); }
    host.msgAll('Prop Hunt: ' + text + (r.found.length ? ' (' + r.found.map(([a, b]) => b + ' found ' + a).join(', ') + ')' : ''), 'green');
  },
  onLeave(host, pid) { const r = this.run; if (!r) return; r.hiders.delete(pid); r.seekers.delete(pid); if (!r.seekers.size) this.end(host, 'No seekers left.'); else if (!r.hiders.size && r.phase === 'seek') this.end(host, 'All hiders gone – the seekers win!'); },
};
export default [prophunt];
