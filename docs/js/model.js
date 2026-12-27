// Modèle familial : accès aux personnes, dates, âges, recherche.
export const S = { data: null, thumbs: {}, key: null, me: null };
export const P = new Map(), F = new Map();
const YEAR = new Date().getFullYear();

export function load(data) {
  S.data = data; P.clear(); F.clear();
  data.fams.forEach(f => F.set(f.id, f));
  data.people.forEach(p => P.set(p.id, p));
  for (const p of P.values()) {
    p.birth = p.ev.find(e => e.t === 'birth'); p.death = p.ev.find(e => e.t === 'death');
    p.bap = p.ev.find(e => e.t === 'baptism');
    p.by = p.birth?.date?.y ?? p.bap?.date?.y; p.dy = p.death?.date?.y;
    p.first = p.g.split(/\s+/)[0] || '';
    p.name = [p.g || 'Prénom inconnu', p.s || '(nom inconnu)'].join(' ');
    p.short = [p.first || '?', p.s || '?'].join(' ');
  }
  // Année de naissance estimée de proche en proche, pour savoir qui peut être en vie.
  for (const p of P.values()) p.est = p.by ?? (p.dy ? p.dy - 60 : undefined);
  for (let i = 0; i < 15; i++) for (const p of P.values()) if (p.est == null) {
    const k = children(p).find(c => c.est != null), s = spouses(p).find(c => c.est != null), a = parents(p).find(c => c.est != null);
    p.est = k ? k.est - 28 : s ? s.est : a ? a.est + 28 : undefined;
  }
  for (const p of P.values()) {
    p.dead = !!p.death || p.ev.some(e => e.t === 'burial') || (p.est != null && p.est < YEAR - 105);
    p.alive = !p.dead && p.est != null && p.est > YEAR - 100;
    const pl = p.ev.map(e => e.p != null ? data.places[e.p].n : '').join(' ');
    p.k1 = norm([p.g, p.s, p.nick].join(' ')); p.k2 = norm([p.occ, pl].join(' '));
  }
}
export const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’\-]/g, ' ');
const get = i => P.get(i);
export const parents = p => { const f = F.get(p.famc); return f ? [f.h, f.w].map(get).filter(Boolean) : []; };
export const father = p => get(F.get(p.famc)?.h);
export const mother = p => get(F.get(p.famc)?.w);
export const families = p => p.fams.map(i => F.get(i)).filter(Boolean)
  .sort((a, b) => (wed(a)?.date?.y ?? 9999) - (wed(b)?.date?.y ?? 9999));
export const wed = f => f.ev.find(e => e.t === 'marriage');
export const partner = (f, p) => get(f.h === p.id ? f.w : f.h);
export const spouses = p => families(p).map(f => partner(f, p)).filter(Boolean);
export const kids = f => f.ch.map(get).filter(Boolean).sort((a, b) => (a.by ?? 9999) - (b.by ?? 9999) || cmpDate(a.birth?.date, b.birth?.date));
export const children = p => families(p).flatMap(kids);
export const siblings = p => { const f = F.get(p.famc); return f ? kids(f).filter(c => c !== p) : []; };
export const halfSiblings = p => { const full = new Set([p, ...siblings(p)]); return [...new Set(parents(p).flatMap(children))].filter(c => !full.has(c)); };
export const cmpDate = (a, b) => (a?.y ?? 9999) - (b?.y ?? 9999) || (a?.m ?? 0) - (b?.m ?? 0) || (a?.d ?? 0) - (b?.d ?? 0);

export function ancestors(p) { // Map personne → profondeur minimale
  const m = new Map([[p, 0]]); let q = [p];
  while (q.length) { const n = []; for (const x of q) for (const a of parents(x)) if (!m.has(a)) { m.set(a, m.get(x) + 1); n.push(a); } q = n; }
  return m;
}
export function descendants(p) {
  const m = new Map([[p, 0]]); let q = [p];
  while (q.length) { const n = []; for (const x of q) for (const a of children(x)) if (!m.has(a)) { m.set(a, m.get(x) + 1); n.push(a); } q = n; }
  return m;
}

const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
export const month = m => MOIS[m - 1];
export function fdate(d) {
  if (!d) return '';
  const base = [d.d === 1 ? '1er' : d.d, d.m && MOIS[d.m - 1], d.y].filter(Boolean).join(' ');
  const q = { ABT: 'vers ', CAL: 'vers ', EST: 'vers ', BEF: 'avant ', AFT: 'après ' }[d.q] ?? '';
  return d.q === 'BET' && d.y2 ? `entre ${base} et ${d.y2}` : q + base;
}
export const years = p => p.by && p.dy ? `${p.by} – ${p.dy}` : p.by ? (p.dead ? `${p.by} – ?` : `${p.by}`) : p.dy ? `? – ${p.dy}` : '';
export function age(p, at) {
  const b = p.birth?.date; if (!b || b.q) return;
  const now = new Date(), e = at ?? (p.dead ? p.death?.date : { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
  if (!e || e.q) return;
  const known = b.m && e.m && (b.m !== e.m || (b.d && e.d));
  const a = e.y - b.y - (known && (e.m < b.m || (e.m === b.m && e.d < b.d)) ? 1 : 0);
  return a >= 0 && a < 120 ? { n: a, approx: !known } : undefined;
}
export const fage = a => a && (a.approx ? 'environ ' : '') + (a.n < 1 ? 'moins d’un an' : a.n + (a.n > 1 ? ' ans' : ' an'));
export const place = e => e?.p != null ? S.data.places[e.p] : undefined;
export const e = p => p.sex === 'F' ? 'e' : '';

export function search(q, list = [...P.values()]) {
  const t = norm(q).split(/\s+/).filter(Boolean); if (!t.length) return [];
  const out = [];
  for (const p of list) {
    const w = p.k1.split(/\s+/); let s = 0, ok = true;
    for (const x of t) {
      if (w[0] === x) s += 6; else if (w.includes(x)) s += 5; else if (w.some(y => y.startsWith(x))) s += 4;
      else if (p.k1.includes(x)) s += 2; else if (p.k2.includes(x) || String(p.by) === x || String(p.dy) === x) s += 1; else { ok = false; break; }
    }
    if (ok) out.push([s + (p.alive ? .5 : 0) + (p.ph.length ? .3 : 0) + (p.est ?? 0) / 1e4, p]);
  }
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
