import { parseDat, SprFile, Things, loadBinary, loadJSON, outfitColor } from './tibia.js';
import { World } from './world.js';
import { Host, SLOTS, STEP_MS } from './host.js';
import { Client } from './client.js';
import { registerCustom, CUSTOM, frItem, chessId } from './custom.js';
import { Panels } from './panels.js';
import { rulesFor } from './rules.js';
import { BitmapFont, loadImage } from './font.js';
import { Minimap } from './minimap.js';
import { Modern } from './modern/assets.js';
import { hostPeer, hostWS, hostBC, joinPeer, joinWS, joinBC, joinRoom, joinRelay, hostRelay, makeRoomCode, localIPs } from './net.js';
import allGames from './games/index.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
// settings: localStorage + a small file next to the game data (survives hard restarts/updates, where localStorage may not be flushed yet)
const SETTINGS_FILE = (() => { try { const path = window.require('path'), os = window.require('os'); return path.join(window.require('process').env.APPDATA || os.homedir(), 'TibiaHalle', 'settings.json'); } catch (e) { return null; } })();
let fileStore = {}; try { if (SETTINGS_FILE) fileStore = JSON.parse(window.require('fs').readFileSync(SETTINGS_FILE, 'utf8')) || {}; } catch (e) { fileStore = {}; }
let _fsT = null; const flushFile = () => { _fsT = null; try { const fs = window.require('fs'), path = window.require('path'); fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true }); fs.writeFileSync(SETTINGS_FILE, JSON.stringify(fileStore)); } catch (e) { } };
const FILE_KEYS = new Set(['updTry', 'name', 'outfit2', 'lastSession', 'lastJoin', 'roomCode', 'autoRejoin', 'settings', 'sideCols', 'panelLayout', 'mmSize', 'gamesList', 'bigMapPos']);
const store = { get(k, d) { try { const v = localStorage.getItem('th_' + k); if (v !== null) return JSON.parse(v); } catch (e) { } return (k in fileStore) ? fileStore[k] : d; },
  set(k, v) { try { localStorage.setItem('th_' + k, JSON.stringify(v)); } catch (e) { } if (SETTINGS_FILE && FILE_KEYS.has(k)) { fileStore[k] = v; if (k === 'name' || k === 'lastSession' || k === 'updTry') flushFile(); else if (!_fsT) _fsT = setTimeout(flushFile, 500); } } };
let things, names, ids, map, layout, outfits, extra, font, client, host = null, conn = null, minimap = null, gamesMeta = [];
const settings = Object.assign({ showNames: true, showFps: false }, store.get('settings', {}));

async function boot() {
  if (window.require) { window.APP_DIR = window.require('path').dirname(decodeURIComponent(new URL(location.href).pathname).replace(/^\/([A-Za-z]:)/, '$1')); window.DATA_DIR = params.get('datadir'); window.NM_DIR = params.get('nm'); }
  window.GAME_VERSION = (await loadJSON('version.json')).version;
  document.title = 'Tibia Arcade v' + window.GAME_VERSION;
  const [datBuf, sprBuf] = await Promise.all([loadBinary('data/Tibia.dat'), loadBinary('data/Tibia.spr')]);
  things = new Things(parseDat(datBuf), new SprFile(sprBuf));
  names = await loadJSON('assets/names.json'); Object.assign(names, registerCustom(things)); window._names = names;
  ids = await loadJSON('assets/ids.json'); map = await loadJSON('assets/map.json'); layout = await loadJSON('assets/layout.json');
  extra = await loadJSON('assets/extra.json'); extra.c2s = {}; for (const [s, c] of Object.entries(extra.s2c)) if (!extra.c2s[c]) extra.c2s[c] = s;
  window.MAP_VERSION = layout.mapVersion || 1;
  // newer graphics from an installed Tibia client (optional)
  modern = new Modern(); things.modern = modern; window._modern = modern;
  // graphics pack (extracted once from a newer Tibia client) next to Tibia.spr + cache of packs received from hosts.
  // Reading an installed Tibia client directly is only a developer option (?modern=<assets dir>).
  await modern.loadPackFiles(window.DATA_DIR);
  modernLocal = params.get('modern') ? modern.tryLoadLocal(params.get('modern')) : false;
  modern.onLoaded = () => { things.outfitCache.clear(); things.modernT.clear(); };
  outfits = (await loadJSON('assets/outfits.json'));
  try { for (const o of await loadJSON('assets/outfits-modern.json')) if (!outfits.some(x => x.name === o.name)) outfits.push({ ...o, modern: true }); } catch (e) { }
  outfits = outfits.filter(o => things.dat.outfit.has(o.m || o.f) || o.modern);
  font = new BitmapFont(await loadImage('assets/otc/verdana-11px-rounded_cp1252.png'), { glyph: 16, yOffset: -2, spacingX: -1, spaceWidth: 4 });
  $('loading').classList.add('hidden'); $('start').classList.remove('hidden');
  setupOutfitWindow(); setupStart(); setupModals(); setupDraggable();
  if (!params.get('auto')) setupRejoin();
  liveUpdate(null); // updates are found + installed automatically, also on the start screen
  if (params.get('auto') === 'host') { $('sName').value = params.get('name') || 'Host'; if (params.get('code')) $('hostCode').value = params.get('code'); if (params.get('fresh')) $('optContinue').checked = false; startHost().catch(err); }
  if (params.get('auto') === 'join') {
    $('sName').value = params.get('name') || 'Guest'; $('joinCode').value = params.get('code') || '';
    if (params.get('retry')) { const t0 = Date.now(); const tryJoin = () => startJoin().catch(e => { if (Date.now() - t0 < 120000) { $('startErr').textContent = 'Waiting for the host to come back… (' + e.message + ')'; $('btnHost').disabled = $('btnJoin').disabled = false; setTimeout(tryJoin, 3000); } else err(e); }); tryJoin(); }
    else startJoin().catch(err);
  }
}
function setupRejoin() {
  const last = store.get('lastSession'); if (!last || !last.code) return;
  const box = $('rejoinBox'); box.classList.remove('hidden');
  $('btnRejoin').textContent = '↻ Back to room ' + last.code + (last.role === 'host' ? ' (you host it)' : ' (join)');
  const go = () => { clearInterval(window._rjT); $('rejoinCount').textContent = ''; $('btnRejoinCancel').classList.add('hidden');
    if (last.role === 'host') { $('hostCode').value = last.code; $('optContinue').checked = true; refreshSaveInfo(); startHost().catch(err); }
    else { $('joinCode').value = last.code; const t0 = Date.now(); const tryJoin = () => startJoin().catch(e => { if (Date.now() - t0 < 120000) { $('startErr').textContent = 'Waiting for the host… (' + e.message + ')'; $('btnHost').disabled = $('btnJoin').disabled = false; window._rjRetry = setTimeout(tryJoin, 3000); } else err(e); }); tryJoin(); } };
  $('btnRejoin').onclick = go;
  const auto = store.get('autoRejoin'); $('optAutoRejoin').checked = auto !== false;
  $('optAutoRejoin').onchange = e => store.set('autoRejoin', e.target.checked);
  if (auto !== false) {
    let n = 3; $('rejoinCount').textContent = 'Going back in ' + n + ' s…'; $('btnRejoinCancel').classList.remove('hidden');
    window._rjT = setInterval(() => { n--; if (n <= 0) go(); else $('rejoinCount').textContent = 'Going back in ' + n + ' s…'; }, 1000);
    $('btnRejoinCancel').onclick = () => { clearInterval(window._rjT); clearTimeout(window._rjRetry); $('rejoinCount').textContent = ''; $('btnRejoinCancel').classList.add('hidden'); };
  }
}
function err(e) { console.error(e); $('startErr').textContent = String(e.message || e); $('btnHost').disabled = $('btnJoin').disabled = false; }

// ================= Outfit window =================
let outfit = Object.assign({ type: 128, head: 78, body: 69, legs: 58, feet: 76, addons: 0, mount: 0 }, store.get('outfit2', {}));
let ofEdit = null, ofPart = 'head', ofDir = 2, ofCallback = null;
function outfitName(type) { const o = outfits.find(o => o.m === type || o.f === type); return o ? o.name : 'Looktype ' + type; }
function setupOutfitWindow() {
  const pal = $('palette');
  for (let i = 0; i < 133; i++) { const d = document.createElement('div'); const [r, g, b] = outfitColor(i); d.style.background = `rgb(${r},${g},${b})`; d.onclick = () => { ofEdit[ofPart] = i; refreshOutfitWin(); }; pal.appendChild(d); }
  document.querySelectorAll('.parts button').forEach(b => b.onclick = () => { ofPart = b.dataset.p; document.querySelectorAll('.parts button').forEach(x => x.classList.toggle('sel', x === b)); refreshOutfitWin(); });
  $('ad1').onchange = $('ad2').onchange = () => { ofEdit.addons = ($('ad1').checked ? 1 : 0) | ($('ad2').checked ? 2 : 0); refreshOutfitWin(); };
  document.querySelectorAll('input[name=sex]').forEach(r => r.onchange = () => { const o = outfits.find(o => o.m === ofEdit.type || o.f === ofEdit.type); if (o) { const t = r.value === 'f' ? (o.f || o.m) : (o.m || o.f); ofEdit.type = t; } refreshOutfitWin(); buildOutfitList(); });
  $('ofRotL').onclick = () => { ofDir = (ofDir + 3) % 4; }; $('ofRotR').onclick = () => { ofDir = (ofDir + 1) % 4; };
  $('ofSearch').oninput = buildOutfitList; $('ofAll').onchange = buildOutfitList;
  const ms = $('ofMount'); ms.innerHTML = '<option value="0">– none –</option>' + extra.mounts.map(m => `<option value="${m.type}">${m.name}</option>`).join('');
  ms.onchange = () => { ofEdit.mount = parseInt(ms.value) || 0; refreshOutfitWin(); };
  $('ofOk').onclick = () => { $('outfitWin').classList.add('hidden'); outfit = { ...ofEdit }; store.set('outfit2', outfit); updateStartPreview(); ofCallback && ofCallback(outfit); };
  $('ofCancel').onclick = () => $('outfitWin').classList.add('hidden');
  let f = 0; setInterval(() => { f++; if (!$('outfitWin').classList.contains('hidden')) drawOutfit($('ofPreview'), ofEdit, ofDir, $('ofWalk').checked, f, 2); if (!$('start').classList.contains('hidden')) drawOutfit($('sPreview'), outfit, 2, false, 0, 1.5); }, 120);
}
function openOutfitWindow(cb) { ofEdit = { ...outfit }; ofCallback = cb; $('ofAllWrap').classList.toggle('hidden', !(client && amAdmin())); $('outfitWin').classList.remove('hidden'); refreshOutfitWin(); buildOutfitList(); }
function buildOutfitList() {
  const q = $('ofSearch').value.toLowerCase(); const sex = document.querySelector('input[name=sex]:checked').value; const el = $('ofList'); el.innerHTML = '';
  let list = outfits.map(o => ({ name: o.name, type: sex === 'f' ? (o.f || o.m) : (o.m || o.f) }));
  if ($('ofAll').checked) { list = []; const ids = new Set(things.dat.outfit.keys()); if (modernLocal) for (const id of modern.raw.outfit.keys()) ids.add(id); for (const k of modern.packs.keys()) if (k.startsWith('outfit')) ids.add(+k.slice(6)); for (const id of [...ids].sort((a, b) => a - b)) list.push({ name: outfitName(id) + ' (' + id + ')', type: id }); }
  for (const o of list) {
    if (q && !o.name.toLowerCase().includes(q)) continue;
    const d = document.createElement('div'); d.className = 'ofitem' + (o.type === ofEdit.type ? ' sel' : ''); d.textContent = o.name;
    d.onclick = () => { ofEdit.type = o.type; refreshOutfitWin(); el.querySelectorAll('.ofitem').forEach(x => x.classList.toggle('sel', x === d)); };
    el.appendChild(d);
  }
}
function refreshOutfitWin() {
  $('ofTitle').textContent = outfitName(ofEdit.type); $('ad1').checked = !!(ofEdit.addons & 1); $('ad2').checked = !!(ofEdit.addons & 2); $('ofMount').value = String(ofEdit.mount || 0);
  const o = outfits.find(o => o.f === ofEdit.type); document.querySelector(`input[name=sex][value=${o && o.f === ofEdit.type && o.m !== ofEdit.type ? 'f' : 'm'}]`).checked = true;
  [...$('palette').children].forEach((d, i) => d.classList.toggle('sel', i === ofEdit[ofPart]));
}
function drawOutfit(cv, o, dir, walking, f, scale) {
  const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, cv.width, cv.height);
  const nf = things.walkFrames(o.mount || o.type); const frame = walking && nf > 1 ? 1 + (f % (nf - 1)) : 0;
  const img = things.outfitCanvas(o, dir, walking, frame); if (!img) return;
  const w = img.width * scale, h = img.height * scale; ctx.drawImage(img, (cv.width - w) / 2 - 6 * scale, (cv.height - h) / 2 - 6 * scale, w, h);
}
function updateStartPreview() { $('sOutfitName').textContent = outfitName(outfit.type) + (outfit.mount ? ' on ' + (extra.mounts.find(m => m.type === outfit.mount) || {}).name : ''); }

// ================= Modals =================
let modalOpenFlag = false;
function modal(text, extraHtml, onOpen, okOnly) {
  return new Promise(res => {
    $('modalText').textContent = text; $('modalExtra').innerHTML = extraHtml || ''; $('modal').classList.remove('hidden'); $('modalCancel').classList.toggle('hidden', !!okOnly); modalOpenFlag = true;
    let get = () => true;
    const done = v => { $('modal').classList.add('hidden'); modalOpenFlag = false; window.removeEventListener('keydown', key, true); res(v); };
    const key = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(get()); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
    if (onOpen) get = onOpen() || get;
    $('modalOk').onclick = () => done(get()); $('modalCancel').onclick = () => done(null);
    window.addEventListener('keydown', key, true);
  });
}
function setupModals() {
  $('btnSettings').onclick = openSettings; $('btnName').onclick = () => { openSettings(); setTimeout(() => { $('setName').focus(); $('setName').select(); }, 50); }; $('setClose').onclick = () => $('settingsWin').classList.add('hidden');
  document.querySelectorAll('[data-set]').forEach(cb => { cb.checked = !!settings[cb.dataset.set]; cb.onchange = () => { settings[cb.dataset.set] = cb.checked; store.set('settings', settings); }; });
  $('setSpeed').oninput = () => { $('setSpeedV').textContent = $('setSpeed').value; };
  $('setSpeed').onchange = () => client && client.send({ r: 'say', text: '/speed ' + $('setSpeed').value });
  $('setTibiaRange').onchange = () => client && client.send({ r: 'say', text: '/tibiarange' });
  const doName = () => { const v = $('setName').value.trim(); if (!v) return; store.set('name', v); if (client) client.send({ r: 'say', text: '/name ' + v }); };
  $('setUpdate').onclick = () => { $('settingsWin').classList.add('hidden'); forceUpdate(); };
  $('setNameBtn').onclick = doName; $('setName').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') doName(); });
  panels = new Panels(store); const cc = panels.counts(); $('setColsL').value = cc.L; $('setColsR').value = cc.R;
  $('setColsL').onchange = $('setColsR').onchange = () => panels.setCounts(+$('setColsL').value, +$('setColsR').value);
  $('setLayoutReset').onclick = () => { panels.reset(); $('setColsL').value = 0; $('setColsR').value = 1; };
}
let panels = null;
function openSettings() {
  $('setName').value = (client && client.my && client.my.name) || store.get('name', '');
  const st = client ? client.world.settings : {}; $('setSpeed').value = st.stepMs || STEP_MS; $('setSpeedV').textContent = $('setSpeed').value; $('setTibiaRange').checked = !!st.tibiaRange;
  $('setSpeed').disabled = $('setTibiaRange').disabled = !amAdmin(); $('settingsWin').classList.remove('hidden');
}
function setupDraggable() {
  document.querySelectorAll('.floatwin').forEach(w => {
    const bar = w.querySelector('.dragbar'); let sx, sy, ox, oy, on = false;
    bar.addEventListener('mousedown', e => { if (e.target.tagName === 'BUTTON') return; on = true; sx = e.clientX; sy = e.clientY; const r = w.getBoundingClientRect(); ox = r.left; oy = r.top; e.preventDefault(); });
    document.addEventListener('mousemove', e => { if (!on) return; w.style.left = Math.max(0, ox + e.clientX - sx) + 'px'; w.style.top = Math.max(0, oy + e.clientY - sy) + 'px'; w.style.right = 'auto'; });
    document.addEventListener('mouseup', () => on = false);
  });
}

// ================= UI bridge for the client =================
const ui = {
  chat(text, color) { const d = document.createElement('div'); d.textContent = new Date().toTimeString().slice(0, 5) + ' ' + text; d.style.color = color || '#ccc'; const log = $('chatlog'); const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 20; log.appendChild(d); while (log.children.length > 400) log.firstChild.remove(); if (atBottom) log.scrollTop = log.scrollHeight; },
  confirm(text) { return modal(text).then(v => !!v); },
  alert(text) { return modal(text, '', null, true); },
  askCount(max, name) {
    return modal('Move how many? (' + name + ')', `<div class="cnt2"><input type="range" id="cntR" min="1" max="${max}" value="${max}"><input id="cntN" type="number" min="1" max="${max}" value="${max}" style="width:64px"></div>`, () => {
      const r = $('cntR'), n = $('cntN'); r.oninput = () => n.value = r.value; n.oninput = () => r.value = n.value; setTimeout(() => { n.focus(); n.select(); }, 0);
      return () => Math.max(1, Math.min(max, parseInt(n.value) || 1));
    });
  },
  modalOpen() { return modalOpenFlag; },
  isTyping() { const a = document.activeElement; return modalOpenFlag || !$('outfitWin').classList.contains('hidden') || (a && a.id !== 'chatin' && ['INPUT', 'SELECT', 'TEXTAREA'].includes(a.tagName) && a.type !== 'checkbox' && a.type !== 'range'); },
  focusChat() { $('chatin').focus(); },
  chatText() { return $('chatin').value; },
  blurChat() { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); },
  setting(k, d) { return settings[k] === undefined ? d : settings[k]; },
  isAdmin() { return amAdmin(); },
  onSnapshot() { renderPlayers(); renderGames(); if (minimap) minimap.ready = false; },
  onRenamed(n) { store.set('name', n); $('sName').value = n; },
  onPlayers() { renderPlayers(); renderGames(); $('btnCreative').classList.toggle('hidden', !amAdmin()); },
  onInventory(inv) { renderInventory(inv); },
  onGameState(op) { for (const g of allGamesList) if (g.id === op.g && g.ui) g.ui.update(op, uiApi()); },
  dropTarget(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null;
    const s = el.closest('[data-slot]'); if (s) return { k: 'slot', s: s.dataset.slot };
    const c = el.closest('[data-cont]'); if (c) return { k: 'cont', i: c.dataset.cont === '' ? undefined : parseInt(c.dataset.cont) };
    if (el.closest('#cont')) return { k: 'cont' };
    if (el.closest('#creativeWin')) return { k: 'trash' };
    if (el.closest('#side') || el.closest('.floatwin') || el.closest('#console')) return { k: 'none' };
    return null;
  },
};
let allGamesList = []; let modern = null, modernLocal = false;
function uiApi() { return { client, things, names, $, send: m => client.send(m), win: { show: (title) => { $('gwTitle').textContent = title; $('gameWin').classList.remove('hidden'); }, hide: () => $('gameWin').classList.add('hidden'), body: $('gwBody') }, confirm: ui.confirm }; }
function amAdmin() { const c = client && client.my; return !!(c && c.admin); }
function renderPlayers() { const el = $('players'); el.innerHTML = ''; for (const c of client.world.creatures.values()) { const d = document.createElement('div'); d.textContent = c.name + (c.admin ? ' ★' : ''); d.style.color = c.id === client.me ? '#7CFC00' : '#ddd'; el.appendChild(d); } }
function renderGames() {
  const el = $('games'); el.innerHTML = ''; if ($('gamesMenu') && !$('gamesMenu').classList.contains('hidden')) renderGamesMenu();
  if (store.get('gamesList')) for (const g of [...gamesMeta].sort((a, b) => a.name.localeCompare(b.name))) {
    const r = document.createElement('div'); r.className = 'game-row';
    const s = document.createElement('span'); s.textContent = g.name; s.title = g.help || g.name; r.appendChild(s);
    if (g.window) { const b = document.createElement('button'); b.textContent = 'Open'; b.title = 'Open the ' + g.name + ' window (play from anywhere)'; b.onclick = () => openGameWindow(g); r.appendChild(b); }
    const b = document.createElement('button'); b.textContent = 'Go'; b.title = 'Walk… well, teleport there'; b.onclick = () => client.send({ r: 'say', text: '/goto ' + g.id }); r.appendChild(b);
    if (amAdmin() && g.reset) { const b2 = document.createElement('button'); b2.textContent = 'Reset'; b2.onclick = () => ui.confirm('Reset ' + g.name + '?').then(ok => ok && client.send({ r: 'say', text: '/reset ' + g.id })); r.appendChild(b2); }
    el.appendChild(r);
  }
  if (amAdmin()) {
    const row = document.createElement('div'); row.style.marginTop = '4px';
    const b = document.createElement('button'); b.textContent = 'Reset all games'; b.onclick = () => ui.confirm('Reset ALL games?').then(ok => ok && client.send({ r: 'say', text: '/reset all' })); row.appendChild(b);
    const f = document.createElement('button'); f.textContent = 'Figures…'; f.title = 'Change the figures of the board games'; f.onclick = openFiguresWindow; row.appendChild(f);
    el.appendChild(row);
  }
  const st = client.world.settings;
  const lr = document.createElement('div'); lr.style.marginTop = '6px';
  lr.innerHTML = `<label class="hint"><input type="checkbox" id="ludoAuto" ${st.ludoAuto ? 'checked' : ''}> Ludo: auto-move</label>`;
  el.appendChild(lr);
  $('ludoAuto').onchange = e => { client.send({ r: 'say', text: '/ludo auto ' + (e.target.checked ? 'on' : 'off') }); e.target.blur(); };
  el.appendChild(ludoSeatsBox());
}
// ---- games menu (grid with pictures) ----
const GAME_EMOJI = { rps: '✊', battleship: '🚢', hangman: '🪢', quiz: '❓', maze: '🌀', race: '🏁', prophunt: '👻', tag: '🏃', duel: '⚔️', poker: '🃏' };
function gameIconId(id) {
  const m = { ludo: ids.ludo_r, schach: chessId('marble', true, 5), reversi: ids.reversi_a, muehle: CUSTOM.mill_white, ttt: CUSTOM.ttt_x, c4: CUSTOM.c4_red, '4gewinnt': CUSTOM.c4_red,
    dame: CUSTOM.dame_rk, gomoku: ids.pearl_b, memory: CUSTOM.mem_back, mines: CUSTOM.mine_bomb, bomber: CUSTOM.bomb, fussball: ids.football, uno: CUSTOM.uno_deck,
    maumau: frItem({ s: 'h', r: 'A' }), schwimmen: frItem({ s: 'c', r: 'K' }), blackjack: frItem({ s: 's', r: 'A' }), poker: frItem({ s: 'd', r: 'A' }), skipbo: frItem(null), phase10: frItem({ s: 'h', r: '10' }),
    kniffel: ids.die1 + 4, fishing: 3578, snake: CUSTOM.trail0, duel: 3264 };
  return m[id];
}
const _iconCache = new Map();
function gameIcon(id, size = 32) {
  const k = id + ':' + size; if (_iconCache.has(k)) return _iconCache.get(k);
  let cv = null; const iid = gameIconId(id);
  if (iid) { try { const img = things.itemIcon(iid, 1); if (img) { cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; const w = img.width || 32, h = img.height || 32; const sc = size / Math.max(w, h); x.drawImage(img, (size - w * sc) / 2, (size - h * sc) / 2, w * sc, h * sc); } } catch (e) { cv = null; } }
  const r = cv ? { cv } : { emoji: GAME_EMOJI[id] || '🎲' }; _iconCache.set(k, r); return r;
}
function showRules(id) {
  if (!id) return;
  const g = gamesMeta.find(x => x.id === id) || gamesMeta.find(x => x.name.toLowerCase().startsWith(String(id).toLowerCase())); if (!g) { ui.chat('Unknown game. Type /games to see all.', '#ff4040'); return; }
  $('rulesTitle').textContent = 'Rules – ' + g.name; $('rulesBody').textContent = rulesFor(g.id, g.help); $('rulesWin').classList.remove('hidden');
}
window._showRules = showRules;
function openGamesMenu() { $('gamesMenu').classList.remove('hidden'); $('gmSearch').value = ''; renderGamesMenu(); }
function renderGamesMenu() {
  const grid = $('gmGrid'); grid.innerHTML = ''; const q = ($('gmSearch').value || '').toLowerCase();
  const head = document.createElement('div'); head.className = 'gmhead'; head.style.gridColumn = '1 / -1';
  if (amAdmin()) {
    const b = document.createElement('button'); b.textContent = 'Reset all games'; b.onclick = () => ui.confirm('Reset ALL games?').then(ok => ok && client.send({ r: 'say', text: '/reset all' })); head.appendChild(b);
    const f = document.createElement('button'); f.textContent = 'Figures…'; f.onclick = openFiguresWindow; head.appendChild(f);
  }
  const lab = document.createElement('label'); lab.className = 'hint'; lab.innerHTML = `<input type="checkbox" ${store.get('gamesList') ? 'checked' : ''}> show the compact game list (Go/Reset) in the side panel`;
  lab.querySelector('input').onchange = e => { store.set('gamesList', e.target.checked); $('gamesListToggle').checked = e.target.checked; renderGames(); }; head.appendChild(lab);
  grid.appendChild(head);
  for (const g of [...gamesMeta].sort((a, b) => a.name.localeCompare(b.name))) {
    if (q && !g.name.toLowerCase().includes(q)) continue;
    const c = document.createElement('div'); c.className = 'gmcard'; c.title = g.help || g.name;
    const im = document.createElement('div'); im.className = 'gmimg'; const ic = gameIcon(g.id, 64); if (ic.cv) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; cv.getContext('2d').drawImage(ic.cv, 0, 0); im.appendChild(cv); } else im.textContent = ic.emoji; c.appendChild(im);
    const n = document.createElement('div'); n.className = 'gmname'; n.textContent = g.name; c.appendChild(n);
    const bs = document.createElement('div'); bs.className = 'gmbtns';
    if (g.window) { const b = document.createElement('button'); b.textContent = 'Open'; b.title = 'Play from anywhere'; b.onclick = () => { $('gamesMenu').classList.add('hidden'); openGameWindow(g); }; bs.appendChild(b); }
    const b = document.createElement('button'); b.textContent = 'Go'; b.title = 'Teleport there'; b.onclick = () => { $('gamesMenu').classList.add('hidden'); client.send({ r: 'say', text: '/goto ' + g.id }); }; bs.appendChild(b);
    if (amAdmin() && g.reset) { const b2 = document.createElement('button'); b2.textContent = 'Reset'; b2.onclick = () => ui.confirm('Reset ' + g.name + '?').then(ok => ok && client.send({ r: 'say', text: '/reset ' + g.id })); bs.appendChild(b2); }
    { const r = document.createElement('button'); r.textContent = 'Rules'; r.onclick = () => showRules(g.id); bs.appendChild(r); }
    c.appendChild(bs);
    im.style.cursor = 'pointer'; im.onclick = () => { $('gamesMenu').classList.add('hidden'); if (g.window) openGameWindow(g); else client.send({ r: 'say', text: '/goto ' + g.id }); };
    grid.appendChild(c);
  }
}
function setupMinimapIcons() {
  const upd = () => { const sp = (client.world.settings && client.world.settings.spots) || []; const list = []; for (const [id, x, y] of sp) { const ic = gameIcon(id, 32); list.push({ x, y, cv: ic.cv, emoji: ic.emoji }); } minimap.icons = list; if (bigMap) bigMap.icons = list; };
  setInterval(upd, 2000); upd();
}
let bigMap = null;
function setupBigMap() {
  bigMap = new Minimap($('bigMapCv'), client); bigMap.shared = minimap; bigMap.zoom = 2;
  const w = $('bigMap'); const pos = store.get('bigMapPos'); if (pos) { w.style.left = pos[0] + 'px'; w.style.top = pos[1] + 'px'; }
  setInterval(() => { if (!w.classList.contains('hidden')) bigMap.draw(); }, 100);
  $('mmBig').onclick = () => w.classList.toggle('hidden'); $('bmClose').onclick = () => w.classList.add('hidden');
  $('bmIn').onclick = () => bigMap.setZoom(bigMap.zoom * 2); $('bmOut').onclick = () => bigMap.setZoom(bigMap.zoom / 2);
  const t = w.querySelector('.mtitle'); t.addEventListener('mousedown', e => { if (e.target.closest('button')) return; const sx = e.clientX - w.offsetLeft, sy = e.clientY - w.offsetTop;
    const mv = ev => { w.style.left = Math.max(0, ev.clientX - sx) + 'px'; w.style.top = Math.max(0, ev.clientY - sy) + 'px'; }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); store.set('bigMapPos', [w.offsetLeft, w.offsetTop]); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up); e.preventDefault(); });
  const sizes = [124, 184, 260]; const applySize = () => { const i = store.get('mmSize') || 0; $('minimap').height = sizes[i % 3]; }; applySize();
  $('mmSize').onclick = () => { store.set('mmSize', ((store.get('mmSize') || 0) + 1) % 3); applySize(); };
}
function setupTurnBanner() {
  const b = document.createElement('div'); b.id = 'turnBanner'; b.className = 'hidden'; $('left').appendChild(b);
  const secs = until => until ? ' · ' + Math.max(0, Math.ceil((until - Date.now()) / 1000)) + 's' : '';
  setInterval(() => { const st = client.world.settings; const me = client.my; if (!me) { b.classList.add('hidden'); return; }
    const inR = (R, m) => R && me.x >= R[0] - m && me.x <= R[2] + m && me.y >= R[1] - m && me.y <= R[3] + m;
    // Ludo
    const L = st.ludoSeats; const R = layout.ludo && layout.ludo.room;
    const seated = L && Object.values(L.seats || {}).includes(me.name);
    if (L && L.turn && (inR(R, 2) || seated)) {
      const name = { r: 'Red', b: 'Blue', g: 'Green', y: 'Yellow' }[L.turn], col = { r: '#e02424', b: '#1f6fe0', g: '#1fae3a', y: '#d8b01a' }[L.turn]; const who = L.seats[L.turn];
      const mine = who === me.name; b.textContent = 'Ludo: ' + (mine ? 'YOUR TURN – ' + name + ' (right-click the die)' : name + "'s turn – " + (who || '?')) + secs(L.until);
      b.style.setProperty('--c', col); b.classList.toggle('mine', mine); b.classList.remove('hidden'); return; }
    // Reversi
    const V = st.reversiTurn;
    if (V && V.turn && inR(V.area, 4)) { b.textContent = 'Reversi: ' + V.turn + "'s turn" + secs(V.until); b.style.setProperty('--c', V.turn === 'White' ? '#9a9a9a' : '#202020'); b.classList.remove('mine'); b.classList.remove('hidden'); return; }
    b.classList.add('hidden'); }, 300);
}
function ludoSeatsBox() {
  const st = client.world.settings; const L = st.ludoSeats || { seats: {}, turn: null }; const me = client.my; const myName = me ? me.name : '';
  const box = document.createElement('div'); box.className = 'ludoseats'; const h = document.createElement('div'); h.className = 'hint'; h.textContent = 'Ludo players' + (L.turn ? '' : ' (no turns – anyone may play)'); box.appendChild(h);
  for (const [c, word, col] of [['r', 'red', '#e02424'], ['b', 'blue', '#1f6fe0'], ['g', 'green', '#1fae3a'], ['y', 'yellow', '#d8b01a']]) {
    const who = L.seats[c]; const row = document.createElement('div'); row.className = 'lseat' + (L.turn === c ? ' turn' : ''); row.style.setProperty('--c', col);
    const n = document.createElement('span'); n.className = 'lsname'; n.textContent = (L.turn === c ? '▶ ' : '') + word[0].toUpperCase() + word.slice(1) + ': ' + (who || 'free'); row.appendChild(n);
    const btn = (t, tip, cmd) => { const b = document.createElement('button'); b.textContent = t; b.title = tip; b.onclick = () => client.send({ r: 'say', text: '/ludo seat ' + word + ' ' + cmd }); row.appendChild(b); };
    if (who !== myName) btn('Me', 'Play this color yourself', 'me');
    if (who !== 'Bot') btn('Bot', 'Let the computer play this color', 'bot');
    if (who) btn('×', 'Make this color free (nobody plays it)', 'free');
    if (amAdmin()) { const sel = document.createElement('select'); sel.title = 'Seat another player on this color'; sel.innerHTML = '<option value="">…</option>' + [...client.world.creatures.values()].filter(p => p.name && !(p.outfit && p.outfit.item) && p.name !== myName).map(p => `<option>${p.name.replace(/[<>&"]/g, '')}</option>`).join(''); sel.onchange = () => { if (sel.value) client.send({ r: 'say', text: '/ludo seat ' + word + ' ' + sel.value }); }; if (sel.options.length > 1) row.appendChild(sel); }
    box.appendChild(row);
  }
  if (L.turn) { const sk = document.createElement('button'); sk.textContent = 'Skip turn'; sk.title = 'Skip the current player (only that player or an admin)'; sk.onclick = () => client.send({ r: 'say', text: '/ludo skip' }); box.appendChild(sk); }
  return box;
}
function openGameWindow(g) {
  if (g.window === 'table') { client.send({ r: 'game', g: g.id, a: 'view' }); return; }
  if (g.window === 'map') openMapWindow(g);
}
let mapWin = null;
function openMapWindow(g) {
  mapWin = g; const L = layout[g.id]; if (!L || !L.area) return;
  window._gwGame = null; $('gwTitle').textContent = g.name; $('gameWin').classList.remove('hidden'); drawMapWindow();
}
function drawMapWindow() {
  if (!mapWin || $('gameWin').classList.contains('hidden') || $('gwTitle').textContent !== mapWin.name) { mapWin = null; return; }
  const [x0, y0, x1, y1] = layout[mapWin.id].area; const b = $('gwBody'); b.innerHTML = '';
  const grid = document.createElement('div'); grid.className = 'mapgrid'; grid.style.gridTemplateColumns = `repeat(${x1 - x0 + 1}, 40px)`;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = client.world.tile(x, y) || []; const it = [...t].reverse().find(i => i.tag && i.tag.zone === mapWin.id) || null;
    const cell = document.createElement('div'); cell.className = 'mapcell'; if (it) { cell.appendChild(itemCanvas(it)); cell.onclick = () => client.send({ r: 'use', u: it.u, x, y }); }
    grid.appendChild(cell);
  }
  b.appendChild(grid); const h = document.createElement('div'); h.className = 'hint'; h.textContent = mapWin.help || ''; b.appendChild(h);
}
function openFiguresWindow() {
  const st = client.world.settings; const rows = [];
  for (const g of allGamesList) { const sets = st['skins_' + g.id]; if (!sets || sets.length < 2) continue; rows.push(`<label class="hint figrow">${g.name} <select data-g="${g.id}">${sets.map(s => `<option value="${s.id}" ${st['skin_' + g.id] === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>`); }
  window._gwGame = null; mapWin = null; $('gwTitle').textContent = 'Figures (host/admin)'; $('gameWin').classList.remove('hidden');
  $('gwBody').innerHTML = '<div class="hint">Changes the look of the pieces for everybody.</div>' + rows.join('');
  $('gwBody').querySelectorAll('select').forEach(sel => sel.onchange = () => { client.send({ r: 'say', text: '/skin ' + sel.dataset.g + ' ' + sel.value }); sel.blur(); });
}
function itemCanvas(it) { const cv = document.createElement('canvas'); cv.width = cv.height = 32; cv.getContext('2d').drawImage(things.itemIcon(it.id, it.n), 0, 0); return cv; }
function fillCell(el, it, from) {
  el.innerHTML = ''; if (!it) return;
  el.appendChild(itemCanvas(it)); if (it.n > 1) { const s = document.createElement('span'); s.className = 'cnt'; s.textContent = it.n; el.appendChild(s); }
  el.title = (names[it.id] || 'item') + (it.n > 1 ? ' (' + it.n + ')' : '');
  el.onmousedown = e => { if (e.button === 0) { e.preventDefault(); client.startDrag({ kind: 'inv', item: it, from }, e); } };
}
function renderInventory(inv) {
  if (!inv) return;
  for (const s of SLOTS) { const el = document.querySelector(`.slot[data-slot=${s}]`); fillCell(el, inv.slots[s], { k: 'slot', s }); if (!inv.slots[s]) el.onmousedown = null; }
  const bp = inv.slots.back; const c = $('cont'); c.innerHTML = '';
  if (!bp || !bp.items) { $('contTitle').textContent = 'No container'; return; }
  $('contTitle').textContent = (names[bp.id] || 'Backpack').replace(/^(a|an) /, '') + ' (' + bp.items.length + '/' + Math.min(40, extra.containers[bp.id] || 20) + ')';
  const cap = Math.min(40, extra.containers[bp.id] || 20);
  for (let i = 0; i < cap; i++) { const el = document.createElement('div'); el.className = 'ccell'; el.dataset.cont = i < bp.items.length ? String(i) : ''; fillCell(el, bp.items[i], { k: 'cont', i }); c.appendChild(el); }
}
// ---- Creative ----
let crList = [], crShown = 0;
function setupCreative() {
  const cats = { all: 'All items' }; for (const k of Object.keys(extra.cats)) cats[k] = k[0].toUpperCase() + k.slice(1);
  $('crCat').innerHTML = Object.entries(cats).map(([k, v]) => `<option value="${k}">${v}</option>`).join('') + '<option value="custom">Arcade pieces</option>';
  $('crCat').onchange = $('crSearch').oninput = filterCreative;
  $('crClose').onclick = () => $('creativeWin').classList.add('hidden');
  $('btnCreative').onclick = () => { $('creativeWin').classList.toggle('hidden'); if (!crList.length) filterCreative(); };
  $('crMore').onclick = () => showCreative(crShown + 200);
  $('crGrid').addEventListener('scroll', e => { const g = e.target; if (g.scrollTop + g.clientHeight > g.scrollHeight - 50 && crShown < crList.length) showCreative(crShown + 200); });
}
function filterCreative() {
  const q = $('crSearch').value.trim().toLowerCase(); const cat = $('crCat').value;
  let base = cat === 'all' ? Object.values(extra.cats).flat() : cat === 'custom' ? [...things.custom.keys()] : (extra.cats[cat] || []);
  if (q) { const num = /^\d+$/.test(q) ? parseInt(q) : null; base = base.filter(id => (num !== null && (String(extra.c2s[id]) === q || id === num)) || (names[id] || '').toLowerCase().includes(q)); }
  crList = base.sort((a, b) => a - b); crShown = 0; $('crGrid').innerHTML = ''; showCreative(200);
}
function showCreative(n) {
  const g = $('crGrid');
  for (; crShown < Math.min(n, crList.length); crShown++) {
    const id = crList[crShown]; const d = document.createElement('div'); d.className = 'crcell'; d.title = (names[id] || '?') + ' [' + (extra.c2s[id] || id) + ']';
    d.appendChild(itemCanvas({ id, n: things.attr(id).stackable ? 1 : undefined }));
    d.onmousedown = e => { if (e.button !== 0) return; e.preventDefault(); client.startDrag({ kind: 'new', item: { id }, from: { k: 'new', id }, onClick: () => client.send({ r: 'move', from: { k: 'new', id }, to: { k: 'cont' }, count: things.attr(id).stackable ? 100 : 1 }) }, e); };
    g.appendChild(d);
  }
  $('crMore').classList.toggle('hidden', crShown >= crList.length);
}

// ================= Persistence (rooms) =================
function savePath(code) {
  if (!window.require) return null;
  const path = window.require('path'), os = window.require('os'), fs = window.require('fs');
  const dir = path.join(process.env.APPDATA || os.homedir(), 'TibiaHalle', 'rooms'); try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { }
  return path.join(dir, code.replace(/[^A-Z0-9]/gi, '') + '.json');
}
function readSave(code) {
  try { const p = savePath(code); if (p) { const fs = window.require('fs'); if (!fs.existsSync(p)) return null; return JSON.parse(fs.readFileSync(p, 'utf8')); } const s = localStorage.getItem('th_room_' + code); return s ? JSON.parse(s) : null; } catch (e) { console.error(e); return null; }
}
function writeSave(code, data) {
  try { const p = savePath(code); const s = JSON.stringify(data); if (p) { const fs = window.require('fs'); fs.writeFileSync(p + '.tmp', s); fs.renameSync(p + '.tmp', p); } else localStorage.setItem('th_room_' + code, s); } catch (e) { console.error('save failed', e); }
}
function refreshSaveInfo() {
  const code = $('hostCode').value.toUpperCase().trim(); const s = code && readSave(code);
  $('contWrap').classList.toggle('hidden', !s);
  if (s) $('saveInfo').textContent = '(saved ' + new Date(s.saved).toLocaleString() + (s.mapVersion !== window.MAP_VERSION ? ', OLD MAP – cannot continue' : '') + ')';
}

// ================= Start =================
function setupStart() {
  $('sName').value = store.get('name', ''); $('sName').addEventListener('input', () => { const v = $('sName').value.trim(); if (v) store.set('name', v); }); $('joinCode').value = store.get('lastJoin', '');
  $('hostCode').value = store.get('roomCode', null) || makeRoomCode();
  $('hostCode').oninput = refreshSaveInfo; $('btnNewCode').onclick = () => { $('hostCode').value = makeRoomCode(); refreshSaveInfo(); };
  refreshSaveInfo(); updateStartPreview();
  $('btnStartOutfit').onclick = () => openOutfitWindow(null);
  $('btnHost').onclick = () => startHost().catch(err);
  $('btnJoin').onclick = () => startJoin().catch(err);
}
function playerName() { const n = $('sName').value.trim() || 'Player'; store.set('name', n); return n; }
function enterGame(sendFn) {
  $('start').classList.add('hidden'); $('game').classList.remove('hidden');
  const world = new World(things);
  client = new Client({ canvas: $('view'), things, names, world, send: sendFn, ui, font, extra }); window._client = client;
  allGamesList = allGames(); gamesMeta = allGamesList.map(g => ({ id: g.id, name: g.name, help: g.help, reset: !g.noReset, window: g.isCards ? 'table' : g.mapWindow ? 'map' : null }));
  client.onTileChange(() => { if (mapWin) { clearTimeout(window._mwT); window._mwT = setTimeout(drawMapWindow, 30); } });
  modern.request = (kind, id) => client.send({ r: 'asset', kind, id });
  minimap = new Minimap($('minimap'), client); setInterval(() => minimap.draw(), 100); setupBigMap(); setupMinimapIcons(); setupTurnBanner();
  $('rulesClose').onclick = () => $('rulesWin').classList.add('hidden'); $('gwRules').onclick = () => showRules(window._gwGame || (mapWin && mapWin.id));
  $('btnGamesMenu').onclick = openGamesMenu; $('gmClose').onclick = () => $('gamesMenu').classList.add('hidden'); $('gmSearch').oninput = renderGamesMenu; $('gmSearch').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') $('gamesMenu').classList.add('hidden'); });
  $('gamesMenu').addEventListener('mousedown', e => { if (e.target.id === 'gamesMenu') $('gamesMenu').classList.add('hidden'); });
  $('gamesListToggle').checked = !!store.get('gamesList'); $('gamesListToggle').onchange = e => { store.set('gamesList', e.target.checked); renderGames(); e.target.blur(); };
  $('mmIn').onclick = () => minimap.setZoom(minimap.zoom * 2); $('mmOut').onclick = () => minimap.setZoom(minimap.zoom / 2);
  $('chatin').addEventListener('keydown', e => {
    // arrows, numpad and Ctrl still walk/turn while the chat has the focus (like Tibia)
    // Shift+Up / Shift+Down = previous / next own message (like Tibia)
    if (e.shiftKey && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); const H = window._chatHist || (window._chatHist = store.get('chatHist', []));
      if (window._chatHi === undefined) window._chatHi = H.length; window._chatHi = Math.max(0, Math.min(H.length, window._chatHi + (e.code === 'ArrowUp' ? -1 : 1)));
      e.target.value = H[window._chatHi] || ''; return; }
    if (/^(Arrow|Numpad\d|Control)/.test(e.code)) { if (!/^Control/.test(e.code)) e.preventDefault(); return; }
    if (e.code === 'Space' && !e.target.value) { e.preventDefault(); return; } // empty chat: space = action key
    if (e.key === 'Enter') { const t = e.target.value; if (t.trim()) { const H = window._chatHist || (window._chatHist = store.get('chatHist', [])); if (H[H.length - 1] !== t) H.push(t); if (H.length > 50) H.shift(); store.set('chatHist', H); window._chatHi = H.length; } if (t.trim() === '/update') forceUpdate(); else if (t.trim() === '/resync') { if (window._resync) window._resync(); } else if (/^\/rules\b/i.test(t.trim())) showRules(t.trim().slice(6).trim() || (window._gwGame || (mapWin && mapWin.id) || 'ludo')); else if (t.trim()) client.send({ r: 'say', text: t }); e.target.value = ''; e.preventDefault(); }
    if (e.key === 'Escape') { e.target.value = ''; }
    e.stopPropagation(); });
  // keep the chat line focused (clicking the map etc. must not steal it)
  document.addEventListener('mouseup', () => setTimeout(() => { const a = document.activeElement; if (!client || $('game').classList.contains('hidden') || window.getSelection().toString()) return; if (!a || a === document.body || a.tagName === 'CANVAS' || a.tagName === 'BUTTON') $('chatin').focus(); }, 0));
  setTimeout(() => $('chatin').focus(), 300);
  $('btnOutfit').onclick = () => openOutfitWindow(o => client.send({ r: 'outfit', outfit: o }));
  $('gwClose').onclick = () => { $('gameWin').classList.add('hidden'); mapWin = null; if (window._gwGame && !window._gwSeated) client.send({ r: 'game', g: window._gwGame, a: 'leave' }); window._gwGame = null; };
  setupCreative();
  ui.chat('Welcome to the Tibia Arcade (v' + window.GAME_VERSION + ')! Type /help for commands.', '#e8c86a');
  if (params.get('note')) ui.chat(params.get('note'), '#888');
  for (const g of allGamesList) if (g.ui && g.ui.init) g.ui.init(uiApi());
  return client;
}

async function startHost() {
  $('btnHost').disabled = $('btnJoin').disabled = true; $('startErr').textContent = 'Starting room…';
  const code = ($('hostCode').value || makeRoomCode()).toUpperCase().trim().replace(/[^A-Z0-9]/g, '') || makeRoomCode(); store.set('roomCode', code); store.set('lastSession', { role: 'host', code });
  if (params.get('brokers')) window.TH_BROKERS = params.get('brokers').split(',');
  const hw = new World(things); hw.loadMap(map);
  const games = allGames(); games._ids = ids;
  host = new Host(hw, games, layout.spawn, layout, extra); window._host = host; host.modern = modern.hasAny() ? modern : null;
  if (params.get('cont') || ($('optContinue').checked && !$('contWrap').classList.contains('hidden'))) { const s = readSave(code); const r = s && host.restore(s); if (r === 'partial') ui.chat('The arcade map was updated, so the room starts fresh – your equipment, backpack and chips were kept.', '#e8c86a'); }
  const info = [];
  if (params.get('net') === 'bc') { await hostBC(code, c => host.attach(c)); info.push('Test mode (BC): ' + code); }
  else {
    hostRelay(code, c => host.attach(c), s => ui.chat(s, '#9f9dfd')).then(r => { window._relay = r; if (r && r.n) ui.chat('Relay ready (' + r.n + ' of 3 servers) – friends behind strict routers can join too.', '#9f9dfd'); }).catch(e => console.warn('relay', e));
    const roomInfo = '<div>Room code:</div><div class="code">' + code + '</div><div class="hint">Your friends enter this code under "Join".</div>';
    if (params.get('net') !== 'relay') {
      // direct connections (PeerJS). After a quick restart the code can still be "taken" by our old session for a while -> keep retrying
      const tryPeer = async (first) => { try { await hostPeer(code, c => host.attach(c), s => ui.chat(s, '#9f9dfd')); if (!first) ui.chat('Direct connections for room ' + code + ' are working again.', '#9f9dfd'); return true; }
        catch (e) { if (first) ui.chat('Direct connections not ready yet (' + (e.type || e.message) + ') – retrying in the background. Friends can still join via the relay.', '#e8c86a'); setTimeout(() => tryPeer(false), 10000); return false; } };
      await tryPeer(true);
    }
    info.push(roomInfo);
    if ($('optWS').checked) {
      const port = parseInt($('optPort').value) || 7272;
      try { await hostWS(port, c => host.attach(c)); info.push('<details style="margin-top:6px"><summary class="hint">Show IP (only needed if the room code does not work)</summary><div>Via IP (port ' + port + '):</div>' + localIPs().map(i => '<div>' + i + '</div>').join('') + '<div class="hint">Over the internet only with port forwarding (TCP ' + port + ') or a VPN like Radmin VPN.</div></details>'); }
      catch (e) { info.push('<div class="err">IP server on port ' + port + ' failed: ' + e.message + '</div>'); }
    }
  }
  const cl = enterGame(m => host.handleLocal(m));
  $('connInfo').innerHTML = info.join('') || 'Local only';
  host.localJoin(playerName(), outfit, op => cl.onOp(structuredClone(op)));
  // autosave
  window._saveRoom = () => writeSave(code, host.serialize());
  setInterval(() => window._saveRoom(), 20000);
  window.addEventListener('beforeunload', () => window._saveRoom());
  liveUpdate({ auto: 'host', code, name: playerName(), cont: '1' });
}
// ---- live update: check GitHub while playing, restart into the new version and come back to the same room ----
const VERSION_URL = 'https://raw.githubusercontent.com/AlexFrr/tibiahalle/main/game/version.json';
let updateTarget = null, updateAvail = 0;
// newest commit straight from GitHub (the raw CDN caches version.json for ~5 min, a commit-specific URL is always fresh)
const REPO = 'AlexFrr/tibiahalle';
async function latestRelease() {
  let sha = null;
  try { const r = await fetch('https://api.github.com/repos/' + REPO + '/commits/main?t=' + Date.now(), { cache: 'no-store', headers: { Accept: 'application/vnd.github.sha' } }); if (r.ok) { const t = (await r.text()).trim(); if (/^[0-9a-f]{40}$/.test(t)) sha = t; } } catch (e) { }
  try { const base = sha ? 'https://raw.githubusercontent.com/' + REPO + '/' + sha : 'https://raw.githubusercontent.com/' + REPO + '/main';
    const r = await fetch(base + '/game/version.json?t=' + Date.now(), { cache: 'no-store' }); const v = (await r.json()).version; return { v, sha }; } catch (e) { return null; }
}
// new versions are installed automatically (no questions): short notice, then restart into the same room
function autoInstall(L) {
  if (window._installing) return;
  const tr = store.get('updTry') || {}; if (tr.v === L.v && (tr.n || 0) >= 2) { if (updateAvail !== L.v) { updateAvail = L.v; if (!updateTarget) updateTarget = {}; showUpdateBanner(L.v); } return; } // failed twice: no restart loop, ask instead
  store.set('updTry', { v: L.v, n: (tr.v === L.v ? tr.n || 0 : 0) + 1 });
  window._installing = true; updateAvail = L.v;
  if (!updateTarget) updateTarget = {};
  let b = $('updBanner'); if (!b) { b = document.createElement('div'); b.id = 'updBanner'; document.body.appendChild(b); }
  let n = 5; const tick = () => { b.innerHTML = 'Installing update <b>v' + L.v + '</b> in ' + n + 's – you come back to the same room automatically.'; if (n-- <= 0) { b.innerHTML = 'Installing update <b>v' + L.v + '</b>…'; restartForUpdate(L.sha); return; } setTimeout(tick, 1000); };
  if (typeof ui !== 'undefined' && client) ui.chat('Update v' + L.v + ' found – installing automatically…', '#e8c86a'); tick();
}
async function forceUpdate() {
  ui.chat('Checking for updates…', '#e8c86a'); const L = await latestRelease();
  if (!L) { ui.chat('Could not reach the update server.', '#ff4040'); return; }
  if (L.v <= window.GAME_VERSION) { ui.chat('You already have the newest version (v' + window.GAME_VERSION + ').', '#e8c86a'); return; }
  updateAvail = L.v; ui.chat('Installing v' + L.v + ' – restarting…', '#e8c86a'); if (!updateTarget) updateTarget = {}; restartForUpdate(L.sha);
}
window._forceUpdate = forceUpdate;
function liveUpdate(auto) {
  updateTarget = auto;
  if (window._updTimer) return; // one checker only
  const check = async () => { if (window._installing) return; const L = await latestRelease(); if (L && L.v > window.GAME_VERSION) autoInstall(L); };
  setTimeout(check, 8000); window._updTimer = setInterval(check, 180000); // GitHub API: max 60 requests per hour per IP
}
function showUpdateBanner(v) {
  let b = $('updBanner'); if (!b) { b = document.createElement('div'); b.id = 'updBanner'; document.body.appendChild(b); }
  b.innerHTML = 'Update <b>v' + v + '</b> is available. <button id="updNow">Update now</button> <span class="hint">(restarts in a few seconds – you come back to the same room' + (host ? ', your friends get reconnected automatically' : '') + ')</span> <button id="updLater">Later</button>';
  $('updNow').onclick = () => restartForUpdate(); $('updLater').onclick = () => b.remove();
}
window._restartForUpdate = () => restartForUpdate();
async function restartForUpdate(sha) {
  if (!updateTarget) return;
  if (sha === undefined) { const L = await latestRelease(); sha = L && L.sha; }
  if (host) { try { window._saveRoom(); } catch (e) { } host.emit({ t: 'hostupdate', v: updateAvail }); }
  if (typeof require !== 'function') { setTimeout(() => location.reload(), 300); return; }
  try {
    const cp = require('child_process'); const env = { ...process.env, TH_AUTO: JSON.stringify(updateTarget) }; delete env.TH_SHOT; if (sha) { env.TH_RAW = 'https://raw.githubusercontent.com/' + REPO + '/' + sha; env.TH_ZIP = 'https://codeload.github.com/' + REPO + '/zip/' + sha; } else { delete env.TH_RAW; delete env.TH_ZIP; }
    cp.spawn(process.env.PORTABLE_EXECUTABLE_FILE || process.env.APPIMAGE || process.execPath, window._relaunchArgs || [], { detached: true, stdio: 'ignore', env }).unref();
  } catch (e) { ui.alert('Automatic restart failed – please close and start the game again. (' + e.message + ')'); return; }
  setTimeout(() => window.close(), 400);
}

async function startJoin() {
  const target = $('joinCode').value.trim(); if (!target) throw new Error('Please enter a room code or an IP.');
  if (params.get('brokers')) window.TH_BROKERS = params.get('brokers').split(',');
  store.set('lastJoin', target); store.set('lastSession', { role: 'join', code: target });
  $('btnHost').disabled = $('btnJoin').disabled = true; $('startErr').textContent = 'Connecting…';
  const isIP = /^[\d.]+(:\d+)?$/.test(target) || target.includes('.') || target.includes(':') || target === 'localhost';
  conn = params.get('net') === 'bc' ? await joinBC(target) : isIP ? await joinWS(target) : params.get('net') === 'relay' ? await joinRelay(target) : await joinRoom(target, s => { $('startErr').textContent = s; });
  const cl = enterGame(m => conn.send(m));
  $('connInfo').innerHTML = 'Connected to ' + (isIP ? target : 'room <b>' + target.toUpperCase() + '</b>') + (conn.relay ? ' <span class="hint">(via relay)</span>' : '') + '<div><button id="btnResync" title="Something looks different than for the others? Load everything again from the host.">Resync</button></div>'; setTimeout(() => { const b = $('btnResync'); if (b) b.onclick = () => window._resync && window._resync(); }, 0);
  conn.onmessage = msg => { if (msg.op) cl.onOp(msg.op); if (msg.ops) for (const op of msg.ops) cl.onOp(op); };
  liveUpdate({ auto: 'join', code: target, name: playerName(), retry: '1' });
  conn.onclose = () => {
    if (window._hostUpdating) { ui.chat('The host is updating – reconnecting automatically…', '#e8c86a'); setTimeout(restartForUpdate, 800); return; }
    ui.chat('Connection to the host was lost.', '#ff4040'); cl.flash('Connection lost.', '#ff4040');
    ui.confirm('The connection to the host was lost. Reconnect now?').then(ok => { if (!ok) return; const u = new URL(location.href); u.searchParams.set('auto', 'join'); u.searchParams.set('code', target); u.searchParams.set('name', playerName()); location.href = u.toString(); });
  };
  conn.send({ r: 'hello', v: window.GAME_VERSION, name: playerName(), outfit });
  // a message got lost on the way (relay) -> load the whole state again so everybody sees the same board
  let lastGap = 0; conn.ongap = () => { if (Date.now() - lastGap < 3000) return; lastGap = Date.now(); conn.send({ r: 'resnap' }); };
  window._resync = () => { conn.send({ r: 'resnap' }); ui.chat('Reloading everything from the host…', '#e8c86a'); };
  // the map did not arrive (e.g. a slow relay) -> ask the host again
  window._gotSnap = false; let snapTries = 0; const snapCheck = setInterval(() => { if (window._gotSnap || conn._closed) { clearInterval(snapCheck); return; } if (++snapTries > 6) { clearInterval(snapCheck); ui.chat('The map could not be loaded from the host – please rejoin.', '#ff4040'); return; } ui.chat('Loading the map from the host…', '#e8c86a'); conn.send({ r: 'resnap' }); }, 8000);
  setInterval(() => { try { conn.send({ r: 'ping' }); } catch (e) { } }, 4000);
  window.addEventListener('beforeunload', () => { try { conn.send({ r: 'bye' }); } catch (e) { } });
}

boot().catch(e => { $('loading').textContent = 'Error while loading: ' + e.message; console.error(e); });
