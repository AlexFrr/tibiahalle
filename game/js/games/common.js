// Hilfsfunktionen für Spiel-Module (laufen nur beim Host)
export function inRect(r, x, y) { return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; }
export function shiftPt(p, d) { return [p[0] + d[0], p[1] + d[1]]; }
export function shiftRect(r, d) { return [r[0] + d[0], r[1] + d[1], r[2] + d[0], r[3] + d[1]]; }

// Direkt in die Welt schreiben (nur im setup, bevor Spieler da sind)
export function put(world, x, y, id, extra = {}) {
  let t = world.tile(x, y); if (!t) { t = []; world.tiles.set(x + ',' + y, t); }
  const it = { u: world.nextUid++, id, ...extra }; t.push(it); return it;
}
export function clearMovables(world, x, y) { const t = world.tile(x, y); if (!t) return; for (let i = t.length - 1; i >= 0; i--) if (world.canMove(t[i])) t.splice(i, 1); }
export function lever(host, x, y, game, action, label) {
  const ids = host.games._ids; clearMovables(host.world, x, y);
  return put(host.world, x, y, ids.lever_l, { tag: { lever: { game, action }, zone: '_fixed' }, text: label });
}
// Alle beweglichen Items im Bereich dem Spiel zuordnen (für Reset)
export function tagZone(world, zone, r) {
  for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) {
    const t = world.tile(x, y); if (!t) continue;
    for (const it of t) if (world.canMove(it) && !it.tag) it.tag = { zone };
  }
}
export function stdReset(game) {
  return (host, c) => { host.resetZone(game.id, game.area); host.effect(game.spawn[0], game.spawn[1], 11); host.msgAll(game.name + ' has been reset' + (c ? ' by ' + c.name : '') + '.', 'green'); game.onReset && game.onReset(host); };
}

// ---------- figure sets (skins) ----------
// sets: [{ id, name, ids: { kind: clientId } }]; items of the game zone with a known kind get transformed
export function setupSkins(host, game, sets) {
  game.skinSets = sets.filter(s => Object.values(s.ids).every(Boolean));
  game.kindMap = new Map(); for (const s of game.skinSets) for (const [k, id] of Object.entries(s.ids)) if (!game.kindMap.has(id)) game.kindMap.set(id, k);
  const key = 'skin_' + game.id; if (!host.world.settings[key]) host.world.settings[key] = game.skinSets[0].id;
  game.kindOf = id => game.kindMap.get(id) || null;
  game.cur = kind => { const s = game.skinSets.find(x => x.id === host.world.settings[key]) || game.skinSets[0]; return s.ids[kind]; };
  game.applySkin = (host, setId) => {
    const set = game.skinSets.find(s => s.id === setId); if (!set) return false;
    const ops = [];
    for (const { x, y, item } of host.world.itemsWhere(i => i.tag && i.tag.zone === game.id)) { const k = game.kindOf(item.id); if (k && set.ids[k] !== item.id) ops.push({ t: 'tf', x, y, u: item.u, id: set.ids[k] }); }
    host.emitBatch(ops);
    for (const b of host.baseline.values()) for (const i of b) if (i.tag && i.tag.zone === game.id) { const k = game.kindOf(i.id); if (k) i.id = set.ids[k]; }
    host.emit({ t: 'setting', k: key, v: setId });
    host.msgAll(game.name + ' figures: ' + set.name, 'green');
    return true;
  };
  game.actions.skin = (host) => { const cur = host.world.settings[key]; const i = game.skinSets.findIndex(s => s.id === cur); game.applySkin(host, game.skinSets[(i + 1) % game.skinSets.length].id); };
  game.skinList = game.skinSets.map(s => ({ id: s.id, name: s.name }));
  host.world.settings['skins_' + game.id] = game.skinList;
}
export function freeNear(host, x, y) {
  const ok = (a, b) => { const t = host.world.tile(a, b); return t && host.world.hasGround(t) && !t.some(i => host.world.attr(i.id).notWalkable || i.tag); };
  for (const [dx, dy] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [2, 0], [0, -2], [-2, 0]]) if (ok(x + dx, y + dy)) return [x + dx, y + dy];
  return null;
}
