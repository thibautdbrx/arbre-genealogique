// Mise en page de l'arbre : ascendants au-dessus, fratrie et descendants en dessous.
import { P, F, father, mother, parents, children, spouses, families, partner, kids, years } from './model.js';
import { esc, face, icon } from './ui.js';

export const W = 184, H = 64, GX = 18, GY = 58;
const shift = (b, dx) => { b.n.forEach(n => n.x += dx); b.l.forEach(l => l.pts.forEach(p => p[0] += dx)); b.c += dx; return b; };
const merge = (a, b) => { a.n.push(...b.n); a.l.push(...b.l); };

const DIM = { W, H, GX, GY, U: H / 2, E: W / 2 }; // U : hauteur du trait d'union, E : demi-largeur où il s'arrête
export function layout(focus, { up, down, open, sib = true, dim = DIM }) {
  const { W, H, GX, GY, U, E } = dim, pad = W / 2 - E;
  const seen = new Set();
  const node = (p, x, y, o = {}) => { seen.add(p); return { p, x, y, ...o }; };
  // Bloc d'ascendance ; b.c = centre de la personne
  function anc(p, d, y) {
    const pa = parents(p), show = pa.length && (open.up.get(p.id) ?? d > 0);
    if (!show) return { w: W, c: W / 2, n: [node(p, 0, y, { plusUp: pa.length > 0, minusUp: false })], l: [] };
    return couple(p, d, y, x => [node(p, x - W / 2, y, { minusUp: open.up.get(p.id) === true })]);
  }
  function couple(p, d, y, own) {
    const y2 = y - H - GY, bs = [father(p), mother(p)].filter(Boolean).map(q => anc(q, d - 1, y2));
    const out = { w: 0, c: 0, n: [], l: [] }; let x = 0;
    bs.forEach(b => { shift(b, x); x += b.w + GX; merge(out, b); });
    out.w = x - GX;
    out.c = bs.length > 1 ? (bs[0].c + bs[1].c) / 2 : bs[0].c;
    out.roots = bs.map(b => b.c); out.py = y2;
    out.n.push(...own(out.c));
    if (own(out.c).length) links(out, [[p, out.c, y]], F.get(p.famc), out.roots, y2);
    return out;
  }
  function links(out, childs, fam, roots, y2) {
    const pp = [P.get(fam.h), P.get(fam.w)].filter(Boolean), two = pp.length > 1;
    const ux = two ? (roots[0] + roots[1]) / 2 : roots[0], uy = two ? y2 + U : y2 + H, bus = y2 + H + GY / 2;
    if (two) out.l.push({ a: pp[0], b: pp[1], pts: [[roots[0] + E, uy], [roots[1] - E, uy]] });
    for (const [c, cx, cy] of childs) pp.forEach((q, i) => out.l.push({ a: c, b: q, pts: [[cx, cy], [cx, bus], [ux, bus], [ux, uy], ...(two ? [[roots[i] + (i ? -E : E), uy]] : [])] }));
  }
  // Bloc de descendance
  function desc(p, d, y, main) {
    const ks = children(p), show = open.down.get(p.id) ?? d > 0, sp = main || show ? families(p).map(f => [f, partner(f, p)]) : [];
    const mates = sp.filter(s => s[1]), rw = W + mates.length * (W + GX);
    const out = { n: [], l: [] }; let x = 0; const groups = [];
    if (show) for (const [f] of sp) {
      const bs = kids(f).map(k => desc(k, d - 1, y + H + GY, false)); if (!bs.length) continue;
      bs.forEach(b => { shift(b, x); x += b.w + GX; merge(out, b); }); groups.push([f, kids(f), bs]);
    }
    const cw = Math.max(0, x - GX), w = Math.max(rw, cw), rx = (w - rw) / 2;
    if (cw && cw < w) { const o = (w - cw) / 2; out.n.forEach(n => n.x += o); out.l.forEach(l => l.pts.forEach(q => q[0] += o)); groups.forEach(g => g[2].forEach(b => b.c += o)); }
    out.n.push(node(p, rx, y, { plusDown: !show && ks.length ? ks.length : 0, minusDown: show && open.down.get(p.id) === true && ks.length > 0 }));
    mates.forEach(([, s], i) => {
      const x1 = rx + (i + 1) * (W + GX);
      out.n.push(node(s, x1, y, { mate: true }));
      out.l.push({ a: p, b: s, pts: [[x1 - GX - pad, y + U], [x1 + pad, y + U]] });
    });
    groups.forEach(([f, ch, bs], gi) => {
      const mi = mates.findIndex(m => m[0] === f), ux = mi < 0 ? rx + W / 2 : rx + (mi + 1) * (W + GX) - GX / 2, uy = mi < 0 ? y + H : y + U;
      const bus = y + H + GY / 2 - (groups.length > 1 ? (gi - (groups.length - 1) / 2) * 10 : 0);
      ch.forEach((c, i) => {
        const base = [[bs[i].c, y + H + GY], [bs[i].c, bus], [ux, bus], [ux, uy]];
        out.l.push({ a: c, b: p, pts: mi < 0 ? base : [...base, [ux - GX / 2 - pad, uy]] });
        if (mi >= 0) out.l.push({ a: c, b: mates[mi][1], pts: [...base.map(q => [...q]), [ux + GX / 2 + pad, uy]] });
      });
    });
    out.w = w; out.c = rx + W / 2; return out;
  }

  const all = { n: [], l: [], c: 0 }, fam = F.get(focus.famc), pa = parents(focus);
  const showUp = pa.length && (open.up.get(focus.id) ?? up > 0);
  if (showUp) {
    const row = sib ? kids(fam) : [focus]; if (!row.includes(focus)) row.push(focus);
    let x = 0; const bs = row.map(k => { const b = shift(desc(k, k === focus ? down : 0, 0, k === focus), x); x += b.w + GX; return b; });
    const c = bs[row.indexOf(focus)].c, low = { n: [], l: [], c: 0 };
    bs.forEach(b => merge(low, b)); const cs = bs.map(b => b.c - c); shift(low, -c);
    const top = couple(focus, up, 0, () => []); const tc = top.c; shift(top, -tc); const roots = top.roots.map(r => r - tc);
    merge(all, low); merge(all, top); links(all, row.map((k, i) => [k, cs[i], 0]), fam, roots, top.py);
  } else {
    const b = desc(focus, down, 0, true); shift(b, -b.c); merge(all, b);
    all.n.find(n => n.p === focus).plusUp = pa.length > 0;
  }
  const xs = all.n.map(n => n.x), ys = all.n.map(n => n.y);
  all.box = { x: Math.min(...xs), y: Math.min(...ys) - 26, w: Math.max(...xs) - Math.min(...xs) + W, h: Math.max(...ys) - Math.min(...ys) + H + 52 };
  return all;
}

export function draw(L, focus, path, me) {
  const pair = new Set(); path?.forEach((p, i) => i && pair.add(p.id + path[i - 1].id).add(path[i - 1].id + p.id));
  const on = new Set(path); const { x, y, w, h } = L.box;
  const d = pts => 'M' + pts.map(p => p.map(v => Math.round(v * 2) / 2 + .5).join(' ')).join('L');
  const svg = `<svg class="wires" style="left:${x - 20}px;top:${y - 20}px" width="${w + 40}" height="${h + 40}" viewBox="${x - 20} ${y - 20} ${w + 40} ${h + 40}" aria-hidden="true">
    <path d="${L.l.map(l => d(l.pts)).join('')}"/><path class="on" d="${L.l.filter(l => pair.has(l.a.id + l.b.id)).map(l => d(l.pts)).join('') || 'M0 0'}"/></svg>`;
  return svg + L.n.map(n => {
    const p = n.p, tag = n.plusUp ? `<button class="tog up" data-up="${p.id}" aria-label="Afficher les parents de ${esc(p.first)}">${icon('plus')}</button>` : n.minusUp ? `<button class="tog up" data-up="${p.id}" aria-label="Masquer les parents de ${esc(p.first)}">${icon('minus')}</button>` : '';
    const dn = n.plusDown ? `<button class="tog dn" data-down="${p.id}" aria-label="Afficher ses ${n.plusDown} enfants">${n.plusDown}${icon('down')}</button>` : n.minusDown ? `<button class="tog dn" data-down="${p.id}" aria-label="Masquer ses enfants">${icon('minus')}</button>` : '';
    return `<div class="node${p === focus ? ' focus' : ''}${on.has(p) && path.length > 1 ? ' on' : ''}${p === me ? ' me' : ''}" style="left:${n.x}px;top:${n.y}px">
      <button class="card" data-p="${p.id}">${face(p)}<span><b>${esc(p.first || 'Inconnu')}</b><em>${esc(p.s || 'nom inconnu')}</em><small>${p === me ? 'vous' : years(p)}</small></span></button>${tag}${dn}</div>`;
  }).join('');
}

/* Éventail des ancêtres */
export function fan(focus, gens, on = new Set()) {
  const A0 = -200, SPAN = 220, R = [58, 118, 178, 246, 352, 458, 564, 670], out = [];
  const pt = (r, a) => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
  const cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s; let defs = '';
  (function cell(p, g, i) {
    if (g > gens) return;
    const n = 2 ** g, da = SPAN / n, a = A0 + i * da, b = a + da, r0 = R[g - 1], r1 = R[g];
    if (g) {
      const big = da > 180 ? 1 : 0;
      const shape = `M${pt(r0, a)}A${r0} ${r0} 0 ${big} 1 ${pt(r0, b)}L${pt(r1, b)}A${r1} ${r1} 0 ${big} 0 ${pt(r1, a)}Z`;
      if (!p) { out.push(`<path class="void" d="${shape}"/>`); }
      else {
        const m = (a + b) / 2; let t;
        if (g < 4) {
          const id = 'f' + g + '_' + i, r = (r0 + r1) / 2, max = Math.floor(da * Math.PI / 180 * r / 7);
          defs += `<path id="${id}a" d="M${pt(r + 5, a)}A${r + 5} ${r + 5} 0 ${big} 1 ${pt(r + 5, b)}"/><path id="${id}b" d="M${pt(r - 11, a)}A${r - 11} ${r - 11} 0 ${big} 1 ${pt(r - 11, b)}"/>`;
          t = `<text class="g"><textPath href="#${id}a" startOffset="50%">${esc(cut(p.first || '?', max))}</textPath></text><text><textPath href="#${id}b" startOffset="50%">${esc(cut(p.s || '?', max))}</textPath></text>`;
        } else {
          const flip = m < -90, r = (r0 + r1) / 2, tr = `translate(${pt(r, m)}) rotate(${(flip ? m + 180 : m).toFixed(2)})`;
          t = g < 7 && g < 6 ? `<g transform="${tr}"><text class="g" y="-3">${esc(cut(p.first || '?', 15))}</text><text y="10">${esc(cut(p.s || '?', 14))}</text></g>`
            : `<g transform="${tr}"><text class="xs" y="3">${esc(cut(p.short, 19))}</text></g>`;
        }
        out.push(`<g class="seg${i < n / 2 ? ' pat' : ''}${on.has(p) ? ' on' : ''}" data-p="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}"><title>${esc(p.name)} ${years(p)}</title><path d="${shape}"/>${t}</g>`);
      }
    }
    if (p) { cell(father(p), g + 1, i * 2); cell(mother(p), g + 1, i * 2 + 1); }
  })(focus, 0, 0);
  const r = R[gens] + 4, low = Math.max(70, r * Math.sin(20 * Math.PI / 180) + 6);
  return { box: { x: -r, y: -r, w: 2 * r, h: r + low + 50 }, svg: `<svg class="fan" width="${2 * r}" height="${r + low}" style="left:${-r}px;top:${-r}px" viewBox="${-r} ${-r} ${2 * r} ${r + low}"><defs>${defs}</defs>${out.join('')}</svg><button class="fan-c" data-p="${focus.id}">${face(focus)}<b>${esc(focus.first)}</b></button>` };
}
