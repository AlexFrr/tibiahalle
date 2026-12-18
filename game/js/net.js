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
export function joinPeer(code) {
  return new Promise((resolve, reject) => {
    if (!window.Peer) { reject(new Error('PeerJS not loaded')); return; }
    const peer = new window.Peer({ config: ICE, debug: 0 });
    const timer = setTimeout(() => { reject(new Error('Room found, but no direct connection possible (strict router/NAT). Workaround: host ticks "Also reachable via IP", both use e.g. Radmin VPN, then enter the host IP here.')); try { peer.destroy(); } catch (e) { } }, 20000);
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
