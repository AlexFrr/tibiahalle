// Netzwerk: Raumcode (PeerJS/WebRTC), direkte IP (WebSocket) und Test-Kanal (BroadcastChannel)
// Verbindung = { send(obj), onmessage(obj), onclose(), close() }
const PREFIX = 'tibiahalle-v1-';
export const DEFAULT_PORT = 7272;

function wrapConn(sendFn, closeFn) { return { send: sendFn, close: closeFn, onmessage: () => {}, onclose: () => {}, _closed: false }; }

export function makeRoomCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' },
  // public relay as a fallback for difficult networks (may be unavailable)
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }] };

// ---------- Host-Seite ----------
export function hostPeer(code, onConn, onStatus) {
  return new Promise((resolve, reject) => {
    if (!window.Peer) { reject(new Error('PeerJS not loaded')); return; }
    const peer = new window.Peer(PREFIX + code, { config: ICE, debug: 0 });
    let opened = false;
    peer.on('open', () => { opened = true; onStatus && onStatus('Room open: ' + code); resolve({ stop: () => peer.destroy() }); });
    peer.on('error', e => { if (!opened) reject(e); else onStatus && onStatus('Room error: ' + e.type); });
    let lastWarn = 0;
    peer.on('disconnected', () => { if (!opened || peer.destroyed) return; if (Date.now() - lastWarn > 60000) { lastWarn = Date.now(); onStatus && onStatus('Lost the room server for a moment – reconnecting… (running games stay connected)'); } setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) { } }, 3000); });
    peer.on('error', e => { if (!opened) { try { peer.destroy(); } catch (x) { } } });
    peer.on('connection', dc => {
      const c = wrapConn(o => { if (dc.open) dc.send(JSON.stringify(o)); }, () => dc.close());
      dc.on('open', () => onConn(c));
      dc.on('data', d => { try { c.onmessage(JSON.parse(d)); } catch (e) { console.error(e); } });
      dc.on('close', () => { if (!c._closed) { c._closed = true; c.onclose(); } });
      dc.on('error', () => { if (!c._closed) { c._closed = true; c.onclose(); } });
    });
  });
}

export function hostWS(port, onConn, onStatus) {
  if (!window.require) return Promise.reject(new Error('only available in the exe'));
  return new Promise((resolve, reject) => {
    const { WebSocketServer } = window.require(window.NM_DIR ? window.require('path').join(window.NM_DIR, 'ws') : 'ws');
    const wss = new WebSocketServer({ port, host: '0.0.0.0' });
    wss.on('listening', () => { onStatus && onStatus('IP server running on port ' + port); resolve({ stop: () => wss.close() }); });
    wss.on('error', e => reject(e));
    wss.on('connection', ws => {
      const c = wrapConn(o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }, () => ws.close());
      ws.on('message', d => { try { c.onmessage(JSON.parse(d.toString())); } catch (e) { console.error(e); } });
      ws.on('close', () => { if (!c._closed) { c._closed = true; c.onclose(); } });
      onConn(c);
    });
  });
}

export function hostBC(room, onConn) {
  const ch = new BroadcastChannel('th-' + room); const conns = new Map();
  ch.onmessage = ev => {
    const m = ev.data; if (m.to !== 'host') return;
    if (m.hello) { const c = wrapConn(o => ch.postMessage({ to: m.from, d: o }), () => { }); conns.set(m.from, c); onConn(c); return; }
    const c = conns.get(m.from); if (!c) return;
    if (m.bye) { conns.delete(m.from); c.onclose(); return; }
    c.onmessage(m.d);
  };
  return Promise.resolve({ stop: () => ch.close() });
}

// ---------- Client-Seite ----------
export function joinPeer(code, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    if (!window.Peer) { reject(new Error('PeerJS not loaded')); return; }
    const peer = new window.Peer({ config: ICE, debug: 0 });
    const timer = setTimeout(() => { reject(new Error('Room found, but no direct connection possible (strict router/NAT). Workaround: host ticks "Also reachable via IP", both use e.g. Radmin VPN, then enter the host IP here.')); try { peer.destroy(); } catch (e) { } }, timeoutMs);
    peer.on('error', e => { clearTimeout(timer); reject(new Error(e.type === 'peer-unavailable' ? 'Room ' + code + ' not found (is the host online?)' : 'Connection error: ' + e.type)); });
    peer.on('open', () => {
      const dc = peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true });
      const c = wrapConn(o => { if (dc.open) dc.send(JSON.stringify(o)); }, () => { dc.close(); peer.destroy(); });
      dc.on('open', () => { clearTimeout(timer); resolve(c); });
      dc.on('data', d => { try { c.onmessage(JSON.parse(d)); } catch (e) { console.error(e); } });
      dc.on('close', () => { if (!c._closed) { c._closed = true; c.onclose(); } });
    });
  });
}

export function joinWS(addr) {
  return new Promise((resolve, reject) => {
    let a = addr.trim(); if (!a.includes(':')) a += ':' + DEFAULT_PORT;
    const ws = new WebSocket('ws://' + a);
    const c = wrapConn(o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }, () => ws.close());
    const timer = setTimeout(() => { reject(new Error('Timeout – ' + a + ' not reachable')); ws.close(); }, 10000);
    ws.onopen = () => { clearTimeout(timer); resolve(c); };
    ws.onerror = () => { clearTimeout(timer); reject(new Error(a + ' not reachable')); };
    ws.onmessage = ev => { try { c.onmessage(JSON.parse(ev.data)); } catch (e) { console.error(e); } };
    ws.onclose = () => { if (!c._closed) { c._closed = true; c.onclose(); } };
  });
}

export function joinBC(room) {
  const ch = new BroadcastChannel('th-' + room); const me = 'c' + Math.random().toString(36).slice(2);
  const c = wrapConn(o => ch.postMessage({ to: 'host', from: me, d: o }), () => { ch.postMessage({ to: 'host', from: me, bye: true }); ch.close(); });
  ch.onmessage = ev => { if (ev.data.to === me) c.onmessage(ev.data.d); };
  ch.postMessage({ to: 'host', from: me, hello: true });
  window.addEventListener('beforeunload', () => c.close());
  return Promise.resolve(c);
}

export function localIPs() {
  if (!window.require) return [];
  const os = window.require('os'); const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const i of list) if (i.family === 'IPv4' && !i.internal) out.push(i.address + ' (' + name + ')');
  return out;
}

// ---------- Relay fallback (no extra tools): encrypted messages via public MQTT brokers ----------
// Used automatically when the direct WebRTC connection cannot be established (strict router/NAT).
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const brokers = () => window.TH_BROKERS || BROKERS;
const te = new TextEncoder(), td = new TextDecoder();
async function sha(s) { return new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s))); }
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
async function roomCrypto(code) {
  code = code.toUpperCase().trim();
  const topic = 'thalle2/' + hex(await sha('topic|' + code)).slice(0, 32);
  const key = await crypto.subtle.importKey('raw', await sha('key|tibiahalle|' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
  // compressed (the map snapshot shrinks from ~1.5 MB to ~100 KB), then encrypted
  const enc = async obj => { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await zip(te.encode(JSON.stringify(obj))))); const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out; };
  const dec = async b => { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)); return JSON.parse(td.decode(await unzip(new Uint8Array(pt)))); };
  return { topic, enc, dec };
}
async function pipe(bytes, stream) { const out = new Response(new Blob([bytes]).stream().pipeThrough(stream)); return new Uint8Array(await out.arrayBuffer()); }
const zip = b => pipe(b, new CompressionStream('deflate-raw')), unzip = b => pipe(b, new DecompressionStream('deflate-raw'));
const CHUNK = 32000;
// framing: [0] + data  |  [1] + id(4) + idx(2) + total(2) + data
function frames(bytes) {
  if (bytes.length <= CHUNK) { const f = new Uint8Array(bytes.length + 1); f[0] = 0; f.set(bytes, 1); return [f]; }
  const id = (Math.random() * 0xffffffff) >>> 0, total = Math.ceil(bytes.length / CHUNK), out = [];
  for (let i = 0; i < total; i++) { const part = bytes.subarray(i * CHUNK, (i + 1) * CHUNK); const f = new Uint8Array(9 + part.length); const v = new DataView(f.buffer); f[0] = 1; v.setUint32(1, id); v.setUint16(5, i); v.setUint16(7, total); f.set(part, 9); out.push(f); }
  return out;
}
function reassembler() {
  const parts = new Map();
  return buf => { const b = new Uint8Array(buf); if (b[0] === 0) return b.subarray(1);
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength); const id = v.getUint32(1), i = v.getUint16(5), n = v.getUint16(7);
    let e = parts.get(id); if (!e) { e = { got: 0, arr: new Array(n), t: Date.now() }; parts.set(id, e); } if (!e.arr[i]) { e.arr[i] = b.slice(9); e.got++; }
    if (e.got < n) { if (parts.size > 50) for (const [k, x] of parts) if (Date.now() - x.t > 60000) parts.delete(k); return null; }
    parts.delete(id); const len = e.arr.reduce((s, a) => s + a.length, 0); const out = new Uint8Array(len); let o = 0; for (const a of e.arr) { out.set(a, o); o += a.length; } return out; };
}
// an ordered async sender per peer (encryption is async, order must be kept)
function sender(client, topic, cr) { let q = Promise.resolve(); return obj => { q = q.then(async () => { const b = await cr.enc(obj); const fs = frames(b); for (let i = 0; i < fs.length; i++) { client.publish(topic, fs[i], { qos: 1 }); if (fs.length > 1) await new Promise(r => setTimeout(r, 25)); } }).catch(e => console.error(e)); }; }
function mqttConnect(url, timeout = 7000) {
  return new Promise((resolve, reject) => {
    if (!window.mqtt) { reject(new Error('relay library missing')); return; }
    const cl = window.mqtt.connect(url, { clientId: 'th' + Math.random().toString(36).slice(2, 12), clean: true, connectTimeout: timeout, reconnectPeriod: 3000, keepalive: 30 });
    const t = setTimeout(() => { try { cl.end(true); } catch (e) { } reject(new Error('timeout')); }, timeout);
    cl.once('connect', () => { clearTimeout(t); resolve(cl); });
  });
}
export async function hostRelay(code, onConn, onStatus) {
  const cr = await roomCrypto(code); const clients = []; let n = 0;
  await Promise.all(brokers().map(async url => {
    let cl; try { cl = await mqttConnect(url); } catch (e) { return; } clients.push(cl); n++;
    const peers = new Map(); // cid -> {c, re}
    cl.subscribe(cr.topic + '/h/+', { qos: 1 });
    let chain = Promise.resolve(); // decrypt/unzip are async: keep the original order!
    cl.on('message', (topic, buf) => { chain = chain.then(() => onMsg(topic, buf)).catch(e => console.error(e)); });
    const onMsg = async (topic, buf) => {
      const cid = topic.split('/').pop(); let p = peers.get(cid); if (!p) { p = { re: reassembler(), c: null }; peers.set(cid, p); }
      const bytes = p.re(buf); if (!bytes) return; let m; try { m = await cr.dec(bytes); } catch (e) { return; }
      if (m.__hello) { if (p.c && !p.c._closed) { p.c._closed = true; p.c.onclose(); } const send = sender(cl, cr.topic + '/c/' + cid, cr);
        let n = 0; const c = wrapConn(o => send({ d: o, n: ++n }), () => { send({ __bye: 1 }); }); p.c = c; send({ __ack: 1 }); onConn(c); return; }
      if (!p.c || p.c._closed) return;
      if (m.__bye) { p.c._closed = true; p.c.onclose(); peers.delete(cid); return; }
      if ('d' in m) try { p.c.onmessage(m.d); } catch (e) { console.error(e); }
    };
  }));
  if (!n) { onStatus && onStatus('Relay fallback not available (only direct connections possible).'); return { stop() { } }; }
  return { n, stop() { for (const c of clients) try { c.end(true); } catch (e) { } } };
}
export async function joinRelay(code, onStatus) {
  const cr = await roomCrypto(code); const cid = Math.random().toString(36).slice(2, 12);
  const list = brokers(); let i = 0;
  for (const url of list) {
    i++; onStatus && onStatus('Trying relay server ' + i + ' of ' + list.length + '…');
    let cl; try { cl = await mqttConnect(url); } catch (e) { onStatus && onStatus('Relay server ' + i + ' not reachable…'); continue; }
    const ok = await new Promise(resolve => {
      const re = reassembler(); const send = sender(cl, cr.topic + '/h/' + cid, cr); let c = null;
      const t = setTimeout(() => resolve(null), 9000);
      cl.subscribe(cr.topic + '/c/' + cid, { qos: 1 }, () => send({ __hello: 1 }));
      let chain = Promise.resolve(), expect = 1;
      cl.on('message', (topic, buf) => { chain = chain.then(() => onMsg(topic, buf)).catch(e => console.error(e)); });
      const onMsg = async (topic, buf) => {
        const bytes = re(buf); if (!bytes) return; let m; try { m = await cr.dec(bytes); } catch (e) { return; }
        if (m.__ack && !c) { clearTimeout(t); c = wrapConn(o => send({ d: o }), () => { send({ __bye: 1 }); setTimeout(() => { try { cl.end(true); } catch (e) { } }, 300); }); c.relay = true; resolve(c); return; }
        if (!c) return;
        if (m.__bye) { if (!c._closed) { c._closed = true; c.onclose(); } return; }
        if ('d' in m) { if (m.n) { if (m.n > expect && c.ongap) c.ongap(); expect = m.n + 1; } try { c.onmessage(m.d); } catch (e) { console.error(e); } }
      };
    });
    if (ok) { window.addEventListener('beforeunload', () => ok.close()); return ok; }
    try { cl.end(true); } catch (e) { }
  }
  throw new Error('Room not reachable (neither direct nor via relay). Is the host online with this code?');
}
// direct first, relay as automatic fallback
export async function joinRoom(code, onStatus) {
  try { return await joinPeer(code, 9000); }
  catch (e) { onStatus && onStatus('Direct connection failed (' + e.message.split('(')[0].trim() + ') – trying the relay…'); return await joinRelay(code, onStatus); }
}
