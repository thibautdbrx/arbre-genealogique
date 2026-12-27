// Calcul du lien de parenté, en français.
import { parents, children, spouses, ancestors, siblings, families, partner } from './model.js';

const arr = n => 'arrière-'.repeat(Math.max(0, n));
const sx = (x, m, f, u) => x.sex === 'F' ? f : x.sex === 'M' ? m : (u ?? m);
const up = (x, d) => d === 1 ? sx(x, 'père', 'mère') : d < 7 ? arr(d - 2) + sx(x, 'grand-père', 'grand-mère') : `ancêtre à la ${d}e génération`;
const down = (x, d) => d === 1 ? sx(x, 'fils', 'fille') : d < 7 ? arr(d - 2) + sx(x, 'petit-fils', 'petite-fille') : `descendant${x.sex === 'F' ? 'e' : ''} à la ${d}e génération`;
export function mate(x, y) { // x est le conjoint de y
  const st = families(y).find(f => partner(f, y) === x)?.st;
  if (st === 'DIVORCED' || st === 'SEPARATED') return sx(x, 'ex-mari', 'ex-femme');
  return st && st !== 'MARRIED' && st !== 'UNKNOWN' ? sx(x, 'compagnon', 'compagne') : sx(x, 'mari', 'femme');
}
/* Chaîne de termes : ['cousine germaine', 'père'] = « cousine germaine du père de… » */
function terms(x, y, a, dx, dy, half) {
  if (!dx) return [up(x, dy)];
  if (!dy) return [down(x, dx)];
  if (dx === 1 && dy === 1) return [(half ? 'demi-' : '') + sx(x, 'frère', 'sœur')];
  if (dx === 1) return [dy === 2 ? sx(x, 'oncle', 'tante') : arr(dy - 3) + sx(x, 'grand-oncle', 'grand-tante')];
  if (dy === 1) return [dx === 2 ? sx(x, 'neveu', 'nièce') : arr(dx - 3) + sx(x, 'petit-neveu', 'petite-nièce')];
  if (dx < dy) return [...terms(x, climb(y, a)[dy - dx], a, dx, dx), up(climb(y, a)[dy - dx], dy - dx)];
  if (dx > dy) return [down(x, dx - dy), ...terms(climb(x, a)[dx - dy], y, a, dy, dy)];
  return [sx(x, 'cousin', 'cousine') + (dx === 2 ? sx(x, ' germain', ' germaine') : dx === 3 ? sx(x, ' issu de germains', ' issue de germains') : ` au ${dx - 1}e degré`)];
}
function climb(from, to) { // chemin ascendant de from à to
  const prev = new Map([[from, null]]), q = [from];
  while (q.length) { const x = q.shift(); if (x === to) break; for (const a of parents(x)) if (!prev.has(a)) { prev.set(a, x); q.push(a); } }
  const r = []; for (let x = to; x; x = prev.get(x)) r.unshift(x);
  return r;
}
export function blood(x, y) {
  const A = ancestors(x), B = ancestors(y); let best = null;
  for (const [a, d] of A) if (B.has(a)) { const t = d + B.get(a); if (!best || t < best.t) best = { a, dx: d, dy: B.get(a), t }; }
  if (!best) return null;
  const { a, dx, dy } = best;
  const half = dx === 1 && dy === 1 && x.famc !== y.famc;
  const rise = climb(y, a), fall = climb(x, a).reverse();
  const common = [a]; if (dx && dy && !half) for (const s of spouses(a)) if (A.get(s) === dx && B.get(s) === dy) common.push(s);
  return { chain: terms(x, y, a, dx, dy, half), dx, dy, common, path: [...rise, ...fall.slice(1)] };
}
function bfs(a, b) {
  const prev = new Map([[a, null]]), q = [a];
  while (q.length) { const x = q.shift(); if (x === b) break; for (const n of [...parents(x), ...children(x), ...spouses(x)]) if (!prev.has(n)) { prev.set(n, x); q.push(n); } }
  if (!prev.has(b)) return null;
  const r = []; for (let x = b; x; x = prev.get(x)) r.unshift(x); return r;
}
/* Ce que x est pour y. */
export function relation(x, y) {
  if (x === y) return { self: true, path: [x] };
  if (spouses(y).includes(x)) return { chain: [mate(x, y)], path: [y, x], union: true };
  const b = blood(x, y); if (b) return b;
  let best = null;
  const keep = c => { if (!best || c.t < best.t) best = c; };
  for (const s of spouses(x)) { // conjoint d'un parent par le sang
    const r = blood(s, y); if (!r) continue;
    const { dx, dy } = r, m = mate(x, s), ex = m.startsWith('ex-');
    const label = ex ? null : dx === 0 && dy === 1 ? sx(x, 'beau-père', 'belle-mère') : dy === 0 && dx === 1 ? sx(x, 'gendre', 'belle-fille')
      : dx === 1 && dy === 1 ? sx(x, 'beau-frère', 'belle-sœur') : dx === 1 ? terms(x, y, null, dx, dy)[0] + ' par alliance' : null;
    keep({ t: dx + dy + 1, chain: label ? [label] : [m, ...r.chain], path: [...r.path, x] });
  }
  for (const s of spouses(y)) { // parent par le sang du conjoint
    const r = blood(x, s); if (!r) continue;
    const { dx, dy } = r, m = mate(s, y), ex = m.startsWith('ex-');
    const label = ex ? null : dx === 0 && dy === 1 ? sx(x, 'beau-père', 'belle-mère') : dy === 0 && dx === 1 ? sx(x, 'beau-fils', 'belle-fille')
      : dx === 1 && dy === 1 ? sx(x, 'beau-frère', 'belle-sœur') : null;
    keep({ t: dx + dy + 1.1, chain: label ? [label] : [...r.chain, m], path: [y, ...r.path] });
  }
  if (best) return { ...best, alliance: true };
  const path = bfs(y, x);
  return path ? { far: true, alliance: true, path } : null;
}
const vowel = s => /^[aeiouéèêhœ]/i.test(s);
const fem = s => /^(demi-sœur|sœur|mère|grand-mère|fille|petite-|tante|grand-tante|nièce|cousine|femme|ex-femme|compagne$|belle-)/.test(s.replace(/^(arrière-)+/, ''));
export const deName = n => (vowel(n) ? 'd’' : 'de ') + n;
const the = l => (vowel(l) ? 'l’' : fem(l) ? 'la ' : 'le ') + l;
const ofThe = l => vowel(l) ? 'de l’' + l : fem(l) ? 'de la ' + l : 'du ' + l;
const linked = x => 'lié' + (x.sex === 'F' ? 'e' : '');
export function toYou(x, me) { // « votre tante », « cousin germain de votre père »
  const r = me && relation(x, me); if (!r) return null;
  if (r.self) return 'c’est vous';
  if (r.far) return linked(x) + ' à vous par alliances';
  const c = r.chain;
  return c.length === 1 ? 'votre ' + c[0] : [c[0], ...c.slice(1, -1).map(ofThe), 'de votre ' + c.at(-1)].join(' ');
}
export function toOther(x, y) { // « la tante de Paul »
  const r = relation(x, y); if (!r) return null;
  if (r.self) return 'la même personne';
  const n = y.first || y.name;
  if (r.far) return linked(x) + ' par alliances à ' + n;
  return [the(r.chain[0]), ...r.chain.slice(1).map(ofThe), deName(n)].join(' ');
}
export function step(a, b) { // ce que b est pour a, sur un chemin
  return parents(a).includes(b) ? sx(b, 'père', 'mère') : children(a).includes(b) ? sx(b, 'fils', 'fille') : spouses(a).includes(b) ? mate(b, a) : siblings(a).includes(b) ? sx(b, 'frère', 'sœur') : '';
}
