// Tibia-like side columns: up to 3 on the left and 3 on the right, windows can be dragged between them and folded.
const COLS = ['L3', 'L2', 'L1', 'R1', 'R2', 'R3'];
export class Panels {
  constructor(store) {
    this.store = store; this.col = id => document.querySelector(`.col.side[data-col="${id}"]`);
    this.panels = [...document.querySelectorAll('.mwin[data-panel]')];
    this.defaultOrder = this.panels.map(p => p.dataset.panel);
    for (const p of this.panels) this.makeDraggable(p);
    for (const id of COLS) this.makeDropTarget(this.col(id));
    this.apply(this.store.get('panelLayout'));
  }
  counts() { const c = this.store.get('sideCols') || { L: 0, R: 1 }; return { L: Math.max(0, Math.min(3, c.L | 0)), R: Math.max(1, Math.min(3, c.R | 0 || 1)) }; }
  setCounts(L, R) { this.store.set('sideCols', { L, R }); this.apply(this.current()); }
  visible(id) { const c = this.counts(); return id[0] === 'L' ? +id[1] <= c.L : +id[1] <= c.R; }
  current() { const out = { cols: {}, folded: [] }; for (const id of COLS) out.cols[id] = [...this.col(id).querySelectorAll(':scope > .mwin[data-panel]')].map(p => p.dataset.panel); for (const p of this.panels) if (p.classList.contains('folded')) out.folded.push(p.dataset.panel); return out; }
  save() { this.store.set('panelLayout', this.current()); }
  apply(lay) {
    const byId = Object.fromEntries(this.panels.map(p => [p.dataset.panel, p]));
    for (const id of COLS) this.col(id).classList.toggle('off', !this.visible(id));
    if (lay && lay.cols) {
      for (const id of COLS) for (const pid of lay.cols[id] || []) if (byId[pid]) this.col(this.visible(id) ? id : 'R1').appendChild(byId[pid]);
      for (const p of this.panels) p.classList.toggle('folded', (lay.folded || []).includes(p.dataset.panel));
    }
    for (const id of COLS) if (!this.visible(id)) for (const p of [...this.col(id).children]) this.col('R1').appendChild(p);
    window.dispatchEvent(new Event('resize'));
  }
  reset() { this.store.set('panelLayout', null); this.store.set('sideCols', { L: 0, R: 1 }); const r1 = this.col('R1'); for (const pid of this.defaultOrder) r1.appendChild(this.panels.find(p => p.dataset.panel === pid)); for (const p of this.panels) p.classList.remove('folded'); this.apply(null); }
  makeDraggable(p) {
    const t = p.querySelector('.mtitle'); t.draggable = true;
    t.addEventListener('click', e => { if (e.target.closest('button,input,select,label')) return; p.classList.toggle('folded'); this.save(); });
    t.addEventListener('dragstart', e => { e.dataTransfer.setData('text/x-panel', p.dataset.panel); e.dataTransfer.effectAllowed = 'move'; p.classList.add('dragging'); this.dragging = p; });
    t.addEventListener('dragend', () => { p.classList.remove('dragging'); this.dragging = null; document.querySelectorAll('.dropok,.dropbefore').forEach(x => x.classList.remove('dropok', 'dropbefore')); });
  }
  makeDropTarget(col) {
    const before = (e) => { for (const p of col.querySelectorAll(':scope > .mwin')) { const r = p.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) return p; } return null; };
    col.addEventListener('dragover', e => { if (!this.dragging) return; e.preventDefault(); col.classList.add('dropok'); col.querySelectorAll('.dropbefore').forEach(x => x.classList.remove('dropbefore')); const b = before(e); if (b && b !== this.dragging) b.classList.add('dropbefore'); });
    col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) { col.classList.remove('dropok'); col.querySelectorAll('.dropbefore').forEach(x => x.classList.remove('dropbefore')); } });
    col.addEventListener('drop', e => { if (!this.dragging) return; e.preventDefault(); const b = before(e); if (b && b !== this.dragging) col.insertBefore(this.dragging, b); else if (!b) col.appendChild(this.dragging); col.classList.remove('dropok'); col.querySelectorAll('.dropbefore').forEach(x => x.classList.remove('dropbefore')); this.save(); window.dispatchEvent(new Event('resize')); });
  }
}
