// Hilfsfunktionen für Spiel-Module (laufen nur beim Host)
export function inRect(r, x, y) { return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; }

// Direkt in die Welt schreiben (nur im setup, bevor Spieler da sind)
export function put(world, x, y, id, extra = {}) {
  let t = world.tile(x, y); if (!t) { t = []; world.tiles.set(x + ',' + y, t); }
  const it = { u: world.nextUid++, id, ...extra }; t.push(it); return it;
}
export function clearMovables(world, x, y) { const t = world.tile(x, y); if (!t) return; for (let i = t.length - 1; i >= 0; i--) if (world.isMovable(t[i].id)) t.splice(i, 1); }
export function lever(host, x, y, game, action, label) {
  const ids = host.games._ids; clearMovables(host.world, x, y);
  return put(host.world, x, y, ids.lever_l, { tag: { lever: { game, action }, zone: '_fixed' }, text: label });
}
// Alle beweglichen Items im Bereich dem Spiel zuordnen (für Reset)
export function tagZone(world, zone, r) {
  for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) {
    const t = world.tile(x, y); if (!t) continue;
    for (const it of t) if (world.isMovable(it.id) && !it.tag) it.tag = { zone };
  }
}
export function stdReset(game) {
  return (host, c) => { host.resetZone(game.id, game.area); host.effect(game.spawn[0], game.spawn[1], 11); host.msgAll(game.name + ' wurde zurückgesetzt' + (c ? ' (' + c.name + ')' : '') + '.', 'green'); game.onReset && game.onReset(host); };
}
