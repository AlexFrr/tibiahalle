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
