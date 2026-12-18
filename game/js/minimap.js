// Tibia-style minimap: 1 pixel per tile from the minimap colors in Tibia.dat
export class Minimap {
  constructor(canvas, client) {
    this.cv = canvas; this.client = client; this.zoom = 2; this.full = null; this.dirty = new Set(); this.ready = false; this.icons = []; this.shared = null;
    this.cv.addEventListener('mousedown', e => {
      if (!this.client.my) return; const r = this.cv.getBoundingClientRect();
      const mx = (e.clientX - r.left) * (this.cv.width / r.width), my = (e.clientY - r.top) * (this.cv.height / r.height);
      const c = this.client.my; const tx = Math.floor(c.x + (mx - this.cv.width / 2) / this.zoom), ty = Math.floor(c.y + (my - this.cv.height / 2) / this.zoom);
      if (e.altKey) { e.preventDefault(); this.client.send({ r: 'say', text: '/tp ' + tx + ' ' + ty }); return; }
      this.client.walkTo(tx, ty);
    });
    this.cv.addEventListener('wheel', e => { e.preventDefault(); this.setZoom(this.zoom * (e.deltaY < 0 ? 2 : 0.5)); }, { passive: false });
    client.onTileChange((x, y) => this.dirty.add(x + ',' + y));
  }
  setZoom(z) { this.zoom = Math.max(1, Math.min(8, z)); }
  color(id) {
    const a = this.client.things.attr(id); const c = a.minimapColor; if (c === undefined || c === 0) return null;
    return [((c / 36) | 0) % 6 * 51, ((c / 6) | 0) % 6 * 51, (c % 6) * 51];
  }
  tileColor(t) { if (!t) return null; for (let i = t.length - 1; i >= 0; i--) { const col = this.color(t[i].id); if (col) return col; } return null; }
  build() {
    const w = this.client.world; if (!w.w) return;
    this.full = document.createElement('canvas'); this.full.width = w.w; this.full.height = w.h;
    const ctx = this.full.getContext('2d'); const img = ctx.createImageData(w.w, w.h);
    for (const [k, t] of w.tiles) { const [x, y] = k.split(',').map(Number); this.setPx(img, x - w.x0, y - w.y0, this.tileColor(t)); }
    ctx.putImageData(img, 0, 0); this.ready = true; this.dirty.clear();
  }
  setPx(img, x, y, col) { if (x < 0 || y < 0 || x >= img.width || y >= img.height) return; const i = (y * img.width + x) * 4; if (col) { img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255; } else img.data[i + 3] = 0; }
  draw() {
    const w = this.client.world; const c = this.client.my; const ctx = this.cv.getContext('2d');
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    if (!c || !w.w) return;
    if (this.shared) { if (!this.shared.ready) this.shared.build(); this.full = this.shared.full; this.ready = true; }
    if (!this.ready) this.build();
    if (this.dirty.size && !this.shared) {
      const fctx = this.full.getContext('2d');
      for (const k of this.dirty) { const [x, y] = k.split(',').map(Number); const col = this.tileColor(w.tile(x, y)); fctx.clearRect(x - w.x0, y - w.y0, 1, 1); if (col) { fctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; fctx.fillRect(x - w.x0, y - w.y0, 1, 1); } }
      this.dirty.clear();
    }
    const z = this.zoom, cw = this.cv.width, ch = this.cv.height;
    const now = performance.now(); const [px, py] = this.client.creaturePos(c, now);
    const fx = px / 32 - w.x0 + 0.5, fy = py / 32 - w.y0 + 0.5;
    ctx.drawImage(this.full, cw / 2 - fx * z, ch / 2 - fy * z, w.w * z, w.h * z);
    // other players (white dots)
    for (const o of w.creatures.values()) { if (o.id === c.id || (o.outfit && o.outfit.item)) continue; const [ox, oy] = this.client.creaturePos(o, now); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(cw / 2 + (ox / 32 - px / 32) * z - 1), Math.round(ch / 2 + (oy / 32 - py / 32) * z - 1), Math.max(2, z), Math.max(2, z)); }
    // game icons
    for (const ic of this.icons) { const sx = cw / 2 + (ic.x + 0.5 - px / 32 - 0.5) * z, sy = ch / 2 + (ic.y + 0.5 - py / 32 - 0.5) * z; const S = z >= 4 ? 18 : 14; if (sx < -S || sy < -S || sx > cw + S || sy > ch + S) continue; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(sx, sy, S / 2 + 1, 0, 7); ctx.fill(); if (ic.cv) ctx.drawImage(ic.cv, sx - S / 2, sy - S / 2, S, S); else { ctx.font = (S - 3) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ic.emoji, sx, sy + 1); } }
    // cross in the middle (own position)
    ctx.fillStyle = '#000'; ctx.fillRect(cw / 2 - 4, ch / 2 - 1, 9, 3); ctx.fillRect(cw / 2 - 1, ch / 2 - 4, 3, 9); ctx.fillStyle = '#ffffff'; ctx.fillRect(cw / 2 - 3, ch / 2, 7, 1); ctx.fillRect(cw / 2, ch / 2 - 3, 1, 7);
  }
}
