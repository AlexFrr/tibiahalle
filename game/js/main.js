import { parseDat, SprFile, Things, loadBinary, loadJSON, outfitColor } from './tibia.js';
import { World } from './world.js';
import { Host } from './host.js';
import { Client } from './client.js';
import { registerCustom } from './custom.js';
import { hostPeer, hostWS, hostBC, joinPeer, joinWS, joinBC, makeRoomCode, localIPs } from './net.js';
import ludo, { SKINS } from './games/ludo.js';
import boards from './games/boards.js';
import football from './games/football.js';

const $ = id => document.getElementById(id);
const SPAWN = [33095, 32851];
const params = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem('th_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('th_' + k, JSON.stringify(v)); } catch (e) { } } };

let things, names, ids, map, outfits, client, host = null, conn = null, gamesMeta = [];

async function boot() {
  if (window.require) { window.APP_DIR = window.require('path').dirname(decodeURIComponent(new URL(location.href).pathname).replace(/^\/([A-Za-z]:)/, '$1')); window.DATA_DIR = params.get('datadir'); window.NM_DIR = params.get('nm'); }
  window.GAME_VERSION = (await loadJSON('version.json')).version;
  document.title = 'Tibia Spielehalle v' + window.GAME_VERSION;
  const [datBuf, sprBuf] = await Promise.all([loadBinary('data/Tibia.dat'), loadBinary('data/Tibia.spr')]);
  things = new Things(parseDat(datBuf), new SprFile(sprBuf));
  names = await loadJSON('assets/names.json'); Object.assign(names, registerCustom(things));
  ids = await loadJSON('assets/ids.json'); map = await loadJSON('assets/map.json'); outfits = (await loadJSON('assets/outfits.json')).filter(o => things.dat.outfit.has(o.m || o.f));
  $('loading').classList.add('hidden'); $('start').classList.remove('hidden');
  setupOutfitEditor();
  $('sName').value = store.get('name', ''); $('joinCode').value = store.get('lastJoin', '');
  $('btnHost').onclick = () => startHost().catch(err);
  $('btnJoin').onclick = () => startJoin().catch(err);
  if (params.get('auto') === 'host') { $('sName').value = params.get('name') || 'Host'; startHost().catch(err); }
  if (params.get('auto') === 'join') { $('sName').value = params.get('name') || 'Gast'; $('joinCode').value = params.get('code') || ''; startJoin().catch(err); }
}
function err(e) { console.error(e); $('startErr').textContent = String(e.message || e); $('btnHost').disabled = $('btnJoin').disabled = false; }

// ---------------- Outfit-Editor ----------------
let outfit = store.get('outfit', { idx: 0, sex: 'm', head: 78, body: 69, legs: 58, feet: 76, addons: 0 }); let part = 'head';
function currentOutfit() { const o = outfits[outfit.idx] || outfits[0]; const type = (outfit.sex === 'f' ? (o.f || o.m) : (o.m || o.f)); return { type, head: outfit.head, body: outfit.body, legs: outfit.legs, feet: outfit.feet, addons: outfit.addons }; }
function setupOutfitEditor() {
  const pal = $('palette');
  for (let i = 0; i < 133; i++) { const d = document.createElement('div'); const [r, g, b] = outfitColor(i); d.style.background = `rgb(${r},${g},${b})`; d.onclick = () => { outfit[part] = i; refreshOutfit(); }; pal.appendChild(d); }
  $('ofPrev').onclick = () => { outfit.idx = (outfit.idx - 1 + outfits.length) % outfits.length; refreshOutfit(); };
  $('ofNext').onclick = () => { outfit.idx = (outfit.idx + 1) % outfits.length; refreshOutfit(); };
  document.querySelectorAll('input[name=sex]').forEach(r => r.onchange = () => { outfit.sex = r.value; refreshOutfit(); });
  $('ad1').onchange = $('ad2').onchange = () => { outfit.addons = ($('ad1').checked ? 1 : 0) | ($('ad2').checked ? 2 : 0); refreshOutfit(); };
  document.querySelectorAll('.parts button').forEach(b => b.onclick = () => { part = b.dataset.p; document.querySelectorAll('.parts button').forEach(x => x.classList.toggle('sel', x === b)); refreshOutfit(); });
  let dir = 2; setInterval(() => { dir = (dir + 1) % 4; drawPreview(dir); }, 1200);
  refreshOutfit();
}
function refreshOutfit() {
  const o = outfits[outfit.idx] || outfits[0]; $('ofName').textContent = o.name;
  document.querySelector(`input[name=sex][value=${outfit.sex}]`).checked = true; $('ad1').checked = !!(outfit.addons & 1); $('ad2').checked = !!(outfit.addons & 2);
  [...$('palette').children].forEach((d, i) => d.classList.toggle('sel', i === outfit[part]));
  store.set('outfit', outfit); drawPreview(2);
}
function drawPreview(dir) {
  const cv = $('sPreview'); const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, 128, 128);
  const img = things.outfitCanvas(currentOutfit(), dir, false, 0); if (img) ctx.drawImage(img, 0, 0, img.width, img.height, 128 - img.width * 2, 128 - img.height * 2, img.width * 2, img.height * 2);
}

// ---------------- Spiel ----------------
function modal(text, extraHtml, onOpen) {
  return new Promise(res => {
    $('modalText').textContent = text; $('modalExtra').innerHTML = extraHtml || ''; $('modal').classList.remove('hidden');
    const done = v => { $('modal').classList.add('hidden'); window.removeEventListener('keydown', key, true); res(v); };
    const key = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(get()); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
    let get = () => true; if (onOpen) get = onOpen() || get;
    $('modalOk').onclick = () => done(get()); $('modalCancel').onclick = () => done(null);
    window.addEventListener('keydown', key, true); $('modalOk').focus();
  });
}
const ui = {
  confirm(text) { return modal(text).then(v => !!v); },
  askCount(max, name) {
    return modal('Move how many? (' + name + ')', `<div class="cnt"><input type="range" id="cntR" min="1" max="${max}" value="${max}"><input id="cntN" type="number" min="1" max="${max}" value="${max}" style="width:60px"></div>`, () => {
      const r = $('cntR'), n = $('cntN'); r.oninput = () => n.value = r.value; n.oninput = () => r.value = n.value; setTimeout(() => n.select(), 0);
      return () => Math.max(1, Math.min(max, parseInt(n.value) || 1));
    });
  },
  chat(text, color) { const d = document.createElement('div'); const t = new Date(); d.textContent = t.toTimeString().slice(0, 5) + ' ' + text; d.style.color = color || '#ddd'; const log = $('chatlog'); log.appendChild(d); while (log.children.length > 300) log.firstChild.remove(); log.scrollTop = log.scrollHeight; },
  isTyping() { const a = document.activeElement; return !$('modal').classList.contains('hidden') || (a && ['INPUT', 'SELECT', 'TEXTAREA'].includes(a.tagName)); },
  focusChat() { $('chatin').focus(); },
  blurChat() { $('chatin').blur(); },
  onSnapshot() { renderPlayers(); renderGames(); },
  onPlayers() { renderPlayers(); renderGames(); },
};
function renderPlayers() { const el = $('players'); el.innerHTML = ''; for (const c of client.world.creatures.values()) { const d = document.createElement('div'); d.textContent = (c.id === client.me ? '➤ ' : '') + c.name + (c.admin ? ' ★' : ''); d.style.color = c.id === client.me ? '#7CFC00' : '#ddd'; el.appendChild(d); } }
function amAdmin() { const c = client.my; return c && c.admin; }
function renderGames() {
  const el = $('games'); el.innerHTML = '';
  for (const g of gamesMeta) {
    const r = document.createElement('div'); r.className = 'game-row';
    const s = document.createElement('span'); s.textContent = g.name; r.appendChild(s);
    const b = document.createElement('button'); b.textContent = 'Hin'; b.onclick = () => client.send({ r: 'say', text: '/goto ' + g.id }); r.appendChild(b);
    if (amAdmin() && g.reset) { const b2 = document.createElement('button'); b2.textContent = 'Reset'; b2.onclick = () => ui.confirm('Reset ' + g.name + '?').then(ok => ok && client.send({ r: 'say', text: '/reset ' + g.id })); r.appendChild(b2); }
    el.appendChild(r);
  }
  if (amAdmin()) { const b = document.createElement('button'); b.textContent = 'Alles zurücksetzen'; b.style.marginTop = '4px'; b.onclick = () => ui.confirm('Reset ALL games?').then(ok => ok && client.send({ r: 'say', text: '/reset alle' })); el.appendChild(b); }
  const st = client.world.settings; $('ludoAuto').checked = !!st.ludoAuto; $('ludoSkin').value = st.ludoSkin || 'ot';
}
function enterGame(sendFn) {
  $('start').classList.add('hidden'); $('game').classList.remove('hidden');
  const world = new World(things);
  client = new Client({ canvas: $('view'), things, names, world, send: sendFn, ui });
  gamesMeta = [ludo, ...boards, football].map(g => ({ id: g.id, name: g.name, reset: true }));
  const sel = $('ludoSkin'); sel.innerHTML = SKINS.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
  sel.onchange = () => { client.send({ r: 'say', text: '/ludo figuren ' + sel.value }); sel.blur(); };
  $('ludoAuto').onchange = e => { client.send({ r: 'say', text: '/ludo auto ' + (e.target.checked ? 'an' : 'aus') }); e.target.blur(); };
  $('chatin').addEventListener('keydown', e => { if (e.key === 'Enter') { const t = e.target.value; if (t.trim()) client.send({ r: 'say', text: t }); e.target.value = ''; e.target.blur(); e.preventDefault(); } if (e.key === 'Escape') e.target.blur(); e.stopPropagation(); });
  $('btnOutfit').onclick = openOutfitDlg;
  ui.chat('Willkommen in der Spielehalle (v' + window.GAME_VERSION + ')! /hilfe zeigt die Befehle.', '#e8c86a');
  if (params.get('note')) ui.chat(params.get('note'), '#999');
  return client;
}
function openOutfitDlg() {
  const box = document.querySelector('.outfitbox'); $('outfitDlgBody').appendChild(box); $('outfitDlg').classList.remove('hidden');
  const back = () => { document.querySelector('.startpanel .col').appendChild(box); $('outfitDlg').classList.add('hidden'); };
  $('ofOk').onclick = () => { client.send({ r: 'outfit', outfit: currentOutfit() }); back(); };
  $('ofCancel').onclick = back;
}
function playerName() { const n = $('sName').value.trim() || 'Spieler'; store.set('name', n); return n; }

async function startHost() {
  $('btnHost').disabled = $('btnJoin').disabled = true; $('startErr').textContent = 'Starte Raum…';
  const hw = new World(things); hw.loadMap(map);
  const games = [ludo, ...boards, football]; games._ids = ids;
  host = new Host(hw, games, SPAWN); window._host = host;
  const code = params.get('code') || store.get('roomCode', null) || makeRoomCode(); store.set('roomCode', code);
  const info = [];
  if (params.get('net') === 'bc') { await hostBC(code, c => host.attach(c)); info.push('Testmodus (BC): ' + code); }
  else {
    try { await hostPeer(code, c => host.attach(c), s => ui.chat(s, '#9f9dfd')); info.push('<div>Raumcode:</div><div class="code">' + code + '</div><div class="hint">Freund gibt den Code bei „Beitreten“ ein.</div>'); }
    catch (e) { info.push('<div class="err">Raumcode nicht verfügbar (' + (e.type || e.message) + '). Internet/Firewall prüfen.</div>'); }
    if ($('optWS').checked) {
      const port = parseInt($('optPort').value) || 7272;
      try { await hostWS(port, c => host.attach(c)); info.push('<div style="margin-top:6px">Per IP (Port ' + port + '):</div>' + localIPs().map(i => '<div>' + i + '</div>').join('') + '<div class="hint">Übers Internet nur mit Portfreigabe ' + port + ' (TCP) im Router oder per VPN (z.B. Radmin VPN).</div>'); }
      catch (e) { info.push('<div class="err">IP-Server Port ' + port + ' nicht möglich: ' + e.message + '</div>'); }
    }
  }
  const cl = enterGame(m => host.handleLocal(m)); window._client = cl;
  $('connInfo').innerHTML = info.join('') || 'Nur lokal';
  host.localJoin(playerName(), currentOutfit(), op => cl.onOp(structuredClone(op)));
}

async function startJoin() {
  const target = $('joinCode').value.trim(); if (!target) throw new Error('Bitte Raumcode oder IP eingeben.');
  store.set('lastJoin', target);
  $('btnHost').disabled = $('btnJoin').disabled = true; $('startErr').textContent = 'Verbinde…';
  const isIP = /^[\d.]+(:\d+)?$/.test(target) || target.includes('.') || target.includes(':') || target === 'localhost';
  conn = params.get('net') === 'bc' ? await joinBC(target) : isIP ? await joinWS(target) : await joinPeer(target);
  const cl = enterGame(m => conn.send(m)); window._client = cl;
  $('connInfo').innerHTML = 'Verbunden mit ' + (isIP ? target : 'Raum <b>' + target.toUpperCase() + '</b>');
  conn.onmessage = msg => { if (msg.op) cl.onOp(msg.op); if (msg.ops) for (const op of msg.ops) cl.onOp(op); };
  conn.onclose = () => { ui.chat('Verbindung zum Host getrennt.', '#ff4040'); cl.flash('Verbindung getrennt – Spiel neu starten.'); };
  conn.send({ r: 'hello', v: window.GAME_VERSION, name: playerName(), outfit: currentOutfit() });
}

boot().catch(e => { $('loading').textContent = 'Fehler beim Laden: ' + e.message; console.error(e); });
