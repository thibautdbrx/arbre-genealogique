// Déplacement et zoom (souris, trackpad, doigts) partagés par les vues de l'arbre.
export class PanZoom {
  constructor(box, layer, { min = .12, max = 2.5 } = {}) {
    Object.assign(this, { box, layer, min, max, x: 0, y: 0, k: 1, moved: false });
    const pts = new Map(); let last = null, start = null;
    const mid = () => { const v = [...pts.values()]; return v.length > 1 ? { x: (v[0].x + v[1].x) / 2, y: (v[0].y + v[1].y) / 2, d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) } : { ...v[0], d: 0 }; };
    box.addEventListener('pointerdown', e => {
      if (e.button) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = mid(); if (pts.size === 1) { start = last; this.moved = false; }
      layer.style.transition = 'none';
    });
    addEventListener('pointermove', this.mv = e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid();
      if (Math.hypot(m.x - start.x, m.y - start.y) > 5 || pts.size > 1) { this.moved = true; box.classList.add('drag'); }
      if (!this.moved) return;
      this.x += m.x - last.x; this.y += m.y - last.y;
      if (last.d && m.d) this.zoom(m.d / last.d, m.x, m.y, true);
      last = m; this.apply();
    });
    const end = e => { if (pts.delete(e.pointerId)) { if (pts.size) last = mid(); else box.classList.remove('drag'); } };
    addEventListener('pointerup', this.up = end); addEventListener('pointercancel', end);
    box.addEventListener('click', e => { if (this.moved) { e.stopPropagation(); e.preventDefault(); this.moved = false; } }, true);
    box.addEventListener('wheel', e => {
      e.preventDefault(); layer.style.transition = 'none';
      if (e.ctrlKey || e.metaKey || (Math.abs(e.deltaY) >= 50 && !e.deltaX && e.deltaMode === 0 && Number.isInteger(e.deltaY)) || e.deltaMode) this.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * (e.ctrlKey ? .012 : .004)), e.clientX, e.clientY, true);
      else { this.x -= e.deltaX; this.y -= e.deltaY; }
      this.apply();
    }, { passive: false });
  }
  zoom(f, cx, cy, now) {
    const r = this.box.getBoundingClientRect(), px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top;
    const k = Math.max(this.min, Math.min(this.max, this.k * f)); f = k / this.k;
    this.x = px - (px - this.x) * f; this.y = py - (py - this.y) * f; this.k = k;
    if (!now) { this.ease(); this.apply(); }
  }
  ease() { this.layer.style.transition = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform .35s cubic-bezier(.2,.7,.2,1)'; }
  apply() { this.layer.style.transform = `translate(${this.x}px,${this.y}px) scale(${this.k})`; }
  center(x, y, k = this.k) { const r = this.box.getBoundingClientRect(); this.k = k; this.x = r.width / 2 - x * k; this.y = r.height / 2 - y * k; this.apply(); }
  fit(b, max = 1, min = this.min) {
    const r = this.box.getBoundingClientRect(), pad = r.width < 700 ? 14 : 44;
    const k = Math.max(min, Math.min(max, (r.width - pad * 2) / b.w, (r.height - pad * 2) / b.h));
    this.center(b.x + b.w / 2, b.y + b.h / 2, k); return k;
  }
  destroy() { removeEventListener('pointermove', this.mv); removeEventListener('pointerup', this.up); removeEventListener('pointercancel', this.up); }
}
