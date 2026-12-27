// Petite carte autonome sur fond OpenStreetMap. Seules les images du fond sont demandées à l'extérieur.
const T = 256, px = (lat, lon, z) => { const n = T * 2 ** z, s = Math.sin(lat * Math.PI / 180); return [(lon + 180) / 360 * n, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
export class SlippyMap {
  constructor(el, onPick) {
    this.el = el; this.onPick = onPick; this.z = 9; this.c = [0, 0]; this.marks = [];
    el.innerHTML = '<div class="tiles"></div><div class="pins"></div><div class="attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></div>';
    this.tiles = el.firstChild; this.pins = el.children[1]; this.live = new Map();
    const pts = new Map(); let last, moved = 0, pd = 0, acc = 0;
    const mid = () => { const v = [...pts.values()]; return [v.reduce((s, p) => s + p[0], 0) / v.length, v.reduce((s, p) => s + p[1], 0) / v.length]; };
    const dist = () => { const v = [...pts.values()]; return v.length > 1 ? Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) : 0; };
    el.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); last = mid(); pd = dist(); if (pts.size === 1) moved = 0; });
    el.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      const m = mid(); moved += Math.abs(m[0] - last[0]) + Math.abs(m[1] - last[1]);
      if (moved > 4 && !el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
      this.c[0] -= m[0] - last[0]; this.c[1] -= m[1] - last[1]; last = m;
      const d = dist(); if (pd && d / pd > 1.5) { this.zoom(1, m); pd = d; } else if (pd && d / pd < .67) { this.zoom(-1, m); pd = d; }
      this.draw();
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size) { last = mid(); pd = 0; } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); acc += e.deltaY * (e.ctrlKey ? 5 : 1); if (Math.abs(acc) > 60) { this.zoom(acc < 0 ? 1 : -1, [e.clientX, e.clientY]); acc = 0; } }, { passive: false });
    el.addEventListener('dblclick', e => { if (!e.target.closest('.pin')) this.zoom(1, [e.clientX, e.clientY]); });
    this.pins.addEventListener('click', e => { const b = e.target.closest('.pin'); if (b && moved < 5) onPick(+b.dataset.i); });
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(el);
  }
  zoom(d, at) {
    const z = Math.max(3, Math.min(16, this.z + d)); if (z === this.z) return;
    const r = this.el.getBoundingClientRect(), o = at ? [at[0] - r.left - r.width / 2, at[1] - r.top - r.height / 2] : [0, 0], f = 2 ** (z - this.z);
    this.c = [(this.c[0] + o[0]) * f - o[0], (this.c[1] + o[1]) * f - o[1]]; this.z = z; this.draw();
  }
  go(lat, lon, z = this.z) { this.z = z; this.c = px(lat, lon, z); this.draw(); }
  fit(ll) {
    const w = this.el.clientWidth - 80, h = this.el.clientHeight - 80;
    for (let z = 12; z >= 3; z--) { const p = ll.map(l => px(l[0], l[1], z)), xs = p.map(a => a[0]), ys = p.map(a => a[1]), b = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      if (b[1] - b[0] <= w && b[3] - b[2] <= h || z === 3) { this.z = z; this.c = [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2]; break; } }
    this.draw();
  }
  set(marks) { this.marks = marks; this.pins.innerHTML = [...marks].sort((a, b) => b.r - a.r).map(m => `<button class="pin" data-i="${m.i}" style="width:${m.r * 2}px;height:${m.r * 2}px" title="${m.t}" aria-label="${m.t}">${m.r > 13 ? m.n : ''}</button>`).join(''); this.byI = new Map(marks.map(m => [m.i, m])); this.draw(); }
  active(i) { this.pins.querySelectorAll('.pin').forEach(p => p.classList.toggle('on', +p.dataset.i === i)); }
  draw() {
    const w = this.el.clientWidth, h = this.el.clientHeight, x0 = Math.round(this.c[0] - w / 2), y0 = Math.round(this.c[1] - h / 2), n = 2 ** this.z, want = new Set();
    for (let x = Math.floor(x0 / T); x * T < x0 + w; x++) for (let y = Math.max(0, Math.floor(y0 / T)); y * T < y0 + h && y < n; y++) {
      const k = `${this.z}/${((x % n) + n) % n}/${y}`; want.add(k); let im = this.live.get(k);
      if (!im) { im = new Image(T, T); im.alt = ''; im.draggable = false; im.src = `https://tile.openstreetmap.org/${k}.png`; this.tiles.append(im); this.live.set(k, im); }
      im.style.transform = `translate(${x * T - x0}px,${y * T - y0}px)`;
    }
    for (const [k, im] of this.live) if (!want.has(k)) { im.remove(); this.live.delete(k); }
    this.pins.querySelectorAll('.pin').forEach(p => { const m = this.byI.get(+p.dataset.i), [a, b] = px(m.lat, m.lon, this.z); p.style.transform = `translate(${a - x0 - m.r}px,${b - y0 - m.r}px)`; });
  }
  destroy() { this.ro.disconnect(); }
}
