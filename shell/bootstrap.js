// Startprogramm der exe: sucht Updates, lädt dann das Spiel (Spielcode ist updatebar, dieses Startprogramm nicht)
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path'); const fs = require('fs');

const REPO = 'AlexFrr/tibiahalle', BRANCH = 'main';
const BUNDLED = path.join(__dirname, 'game');
const DATA = path.join(__dirname, 'data');
const NM = path.join(__dirname, 'node_modules');
let UPDATED; // wird nach app.ready gesetzt

function readVer(dir) { try { return JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8')).version || 0; } catch (e) { return 0; } }
function gameDir() { const u = readVer(UPDATED), b = readVer(BUNDLED); return u > b && fs.existsSync(path.join(UPDATED, 'index.html')) ? UPDATED : BUNDLED; }

async function fetchT(url, ms) { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); try { return await fetch(url, { signal: c.signal, cache: 'no-store', headers: { 'User-Agent': 'TibiaHalle' } }); } finally { clearTimeout(t); } }

async function checkUpdate(status) {
  try {
    const cur = readVer(gameDir());
    status('Suche nach Updates…');
    const r = await fetchT((process.env.TH_RAW || `https://raw.githubusercontent.com/${REPO}/${BRANCH}`) + `/game/version.json?t=${Date.now()}`, 6000);
    if (!r.ok) return 'Kein Update-Server erreichbar (' + r.status + ')';
    const remote = (await r.json()).version || 0;
    if (remote <= cur) return null;
    status(`Lade Update v${remote}…`);
    const z = await fetchT(process.env.TH_ZIP || `https://codeload.github.com/${REPO}/zip/refs/heads/${BRANCH}`, 120000);
    if (!z.ok) return 'Update-Download fehlgeschlagen (' + z.status + ')';
    const buf = Buffer.from(await z.arrayBuffer());
    const AdmZip = require('adm-zip'); const zip = new AdmZip(buf);
    const tmp = UPDATED + '_new'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    let n = 0;
    for (const e of zip.getEntries()) {
      const m = e.entryName.match(/^[^/]+\/game\/(.+)$/); if (!m || e.isDirectory) continue;
      const out = path.join(tmp, m[1]); if (!out.startsWith(tmp)) continue;
      fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, e.getData()); n++;
    }
    if (!n || readVer(tmp) !== remote) return 'Update unvollständig – übersprungen';
    fs.rmSync(UPDATED, { recursive: true, force: true }); fs.renameSync(tmp, UPDATED);
    status(`Update v${remote} installiert.`);
    return null;
  } catch (e) { return 'Update-Prüfung übersprungen: ' + (e.name === 'AbortError' ? 'Zeitüberschreitung' : e.message); }
}

function createWindow() {
  const win = new BrowserWindow({ width: 1280, height: 860, minWidth: 900, minHeight: 600, backgroundColor: '#1b1b1b', title: 'Tibia Spielehalle', autoHideMenuBar: true,
    webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } });
  Menu.setApplicationMenu(null);
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="background:#1b1b1b;color:#e8c86a;font:18px Verdana;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div id=s>Starte…</div></body>'));
  const status = t => win.webContents.executeJavaScript(`document.getElementById('s') && (document.getElementById('s').textContent=${JSON.stringify(t)})`).catch(() => {});
  win.webContents.once('did-finish-load', async () => {
    const note = await checkUpdate(status);
    const dir = gameDir();
    const q = { datadir: DATA, nm: NM, ver: String(readVer(dir)), note: note || '' };
    if (process.env.TH_AUTO) Object.assign(q, JSON.parse(process.env.TH_AUTO));
    win.loadFile(path.join(dir, 'index.html'), { query: q });
    if (process.env.TH_SHOT) setTimeout(async () => { const img = await win.webContents.capturePage(); fs.writeFileSync(process.env.TH_SHOT, img.toPNG()); app.quit(); }, 15000);
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
    if (input.type === 'keyDown' && input.key === 'F5') win.webContents.reload();
  });
}

if (process.env.TH_UD) app.setPath('userData', process.env.TH_UD);
app.whenReady().then(() => { UPDATED = path.join(app.getPath('userData'), 'game'); createWindow(); });
app.on('window-all-closed', () => app.quit());
