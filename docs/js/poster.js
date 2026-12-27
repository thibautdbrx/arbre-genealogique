// Affiche de l'arbre : page dessinée en millimètres, à télécharger en PDF ou en image, ou à imprimer.
import { S, father, mother, ancestors, descendants, years, norm } from './model.js';
import { deName } from './kin.js';
import { $, $$, esc, icon, portrait, dialog, toast } from './ui.js';
import { layout } from './tree.js';

const FORMATS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594] };
const FONT = "'Helvetica Neue',Helvetica,Arial,sans-serif", INK = '#111', MUT = '#5a5a60', BLUE = '#002FA7';
const pen = document.createElement('canvas').getContext('2d');
const wide = (t, s, b) => { pen.font = `${b ? 700 : 400} 100px ${FONT}`; return pen.measureText(t).width * s / 100; };
const n1 = v => +v.toFixed(2);
/* Réduit un peu le texte, puis le coupe, pour qu'il tienne dans la largeur donnée. */
function fit(t, s, b, max) {
  const w = wide(t, s, b); if (w <= max) return [t, s];
  const z = Math.max(s * .8, s * max / w); if (wide(t, z, b) <= max * 1.01) return [t, z];
  while (t.length > 1 && wide(t + '…', z, b) > max) t = t.slice(0, -1); return [t.trimEnd() + '…', z];
}
const say = (x, y, t, s, { b, f = INK, a = 'middle', max = 1e9, ls = 0 } = {}) => { const [u, z] = fit(String(t), s, b, max); return `<text x="${n1(x)}" y="${n1(y)}" font-size="${n1(z)}"${b ? ' font-weight="700"' : ''} fill="${f}" text-anchor="${a}"${ls ? ` letter-spacing="${n1(ls * z)}"` : ''}>${esc(u)}</text>`; };
const sur = p => p.s || (p.first ? 'nom inconnu' : '');
const dates = (p, o) => o.discret && p.alive ? '' : years(p);

function medal(p, cx, cy, d, pics, main) { // carré = homme, rond = femme
  const x = n1(cx - d / 2), y = n1(cy - d / 2), r = d / 2, src = pics?.get(p.id), f = p.sex === 'F';
  const shape = (e, k = 0) => f ? `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r + k)}" ${e}/>` : p.sex === 'M' ? `<rect x="${n1(x - k)}" y="${n1(y - k)}" width="${d + 2 * k}" height="${d + 2 * k}" ${e}/>` : `<path d="M${cx} ${y - k}L${cx + r + k} ${cy}L${cx} ${cy + r + k}L${x - k} ${cy}Z" ${e}/>`;
  const ini = ((p.first[0] ?? '') + (p.s[0] ?? '')) || '?';
  return (main ? shape(`fill="${BLUE}"`, 4) : '') + (src ? `<image href="${src}" x="${x}" y="${y}" width="${d}" height="${d}"${f ? ' clip-path="url(#pc)"' : ''}/>` : shape('fill="#e9e9ec"') + say(cx, cy + d * .12, ini, d * .34, { f: MUT }));
}

/* Arbre : portraits au-dessus des noms, sans cadre */
function treeArt(focus, o, pics) {
  const D = pics ? { W: 108, H: 126, GX: 14, GY: 44, U: 36, E: 38 } : { W: 112, H: 50, GX: 14, GY: 46, U: 14, E: 56 };
  const L = layout(focus, { up: o.up, down: o.down, open: { up: new Map(), down: new Map() }, sib: o.sib, dim: D });
  const wires = `<path d="${L.l.map(l => 'M' + l.pts.map(p => p.map(n1).join(' ')).join('L')).join('')}" fill="none" stroke="#8d8d95" stroke-width="1.2"/>`;
  const art = L.n.map(({ p, x, y }) => {
    const c = x + D.W / 2, t = pics ? y + 92 : y + 17, me = p === focus, f = me ? BLUE : INK;
    return (pics ? medal(p, c, y + 36, 72, pics, me) : '') + say(c, t, p.first || 'Inconnu', 14, { b: 1, f, max: D.W }) + say(c, t + 13.5, sur(p), 11.5, { f, max: D.W }) + say(c, t + 26, dates(p, o), 10.5, { f: MUT, max: D.W });
  }).join('');
  const xs = L.n.map(n => n.x), ys = L.n.map(n => n.y), x = Math.min(...xs), y = Math.min(...ys) - 4;
  return { art: wires + art, box: { x, y, w: Math.max(...xs) - x + D.W, h: Math.max(...ys) - y + D.H }, small: 10.5, who: L.n.map(n => n.p) };
}

/* Éventail : portraits sur les quatre premières générations */
function fanArt(focus, o, pics) {
  const A0 = -200, SPAN = 220, R = [pics ? 66 : 58], who = [focus], out = []; let defs = '', small = 10.5;
  for (let g = 1; g <= o.up; g++) R.push(R[g - 1] + (g < 5 ? (pics ? 92 : 50) : g < 6 ? 106 : 116));
  const pt = (r, a) => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)].map(n1).join(' ');
  const arc = (r, a, b) => `M${pt(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(r, b)}`;
  (function cell(p, g, i) {
    if (g) {
      const da = SPAN / 2 ** g, a = A0 + i * da, b = a + da, r0 = R[g - 1], r1 = R[g], m = (a + b) / 2, big = da > 180 ? 1 : 0;
      const shape = `${arc(r0, a, b)}L${pt(r1, b)}A${r1} ${r1} 0 ${big} 0 ${pt(r1, a)}Z`;
      if (!p) { out.unshift(`<path d="${shape}" fill="none" stroke="#e6e6e9"/>`); return; }
      who.push(p); let t = '';
      if (g < 5) {
        const line = (r, s, z, k, op) => { const id = `pt${g}_${i}${k}`, [u, v] = fit(s, z, op.b, da * Math.PI / 180 * r - 8); defs += `<path id="${id}" d="${arc(r, a, b)}"/>`; return `<text font-size="${n1(v)}"${op.b ? ' font-weight="700"' : ''} fill="${op.f ?? INK}" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${esc(u)}</textPath></text>`; };
        t = line(r0 + 33, p.first || 'Inconnu', 13, 'a', { b: 1 }) + line(r0 + 20.5, sur(p), 11, 'b', {}) + line(r0 + 8, dates(p, o), 10.5, 'c', { f: MUT });
        if (pics) { const r = r0 + 67; t += medal(p, r * Math.cos(m * Math.PI / 180), r * Math.sin(m * Math.PI / 180), 40, pics); }
      } else {
        const r = (r0 + r1) / 2, z = g < 6 ? 11.5 : g < 7 ? 10 : 8, max = r1 - r0 - 8, y = dates(p, o); small = Math.min(small, z - .5);
        t = `<g transform="translate(${pt(r, m)}) rotate(${n1(m < -90 ? m + 180 : m)})">` + (g < 6 ? say(0, -8, p.first || 'Inconnu', z, { b: 1, max }) + say(0, 4, sur(p), z - .5, { max }) + say(0, 16, y, z - 1, { f: MUT, max }) : g < 7 ? say(0, -2, p.short, z, { b: 1, max }) + say(0, 9, y, z - .5, { f: MUT, max }) : say(0, 3, p.short, z, { max })) + '</g>';
      }
      out.push(`<path d="${shape}" fill="${i < 2 ** g / 2 ? '#f7f7f8' : '#fff'}" stroke="#8d8d95"/>${t}`);
    }
    if (p && g < o.up) { cell(father(p), g + 1, i * 2); cell(mother(p), g + 1, i * 2 + 1); }
  })(focus, 0, 0);
  const r = R[o.up] + 2, low = Math.max(74, r * Math.sin(20 * Math.PI / 180) + 2);
  const mid = (pics ? medal(focus, 0, -8, 74, pics, true) : '') + say(0, pics ? 50 : -2, focus.first, 17, { b: 1, f: BLUE, max: 116 }) + say(0, pics ? 65 : 13, focus.s, 11.5, { f: BLUE, max: 116 });
  return { art: `<defs>${defs}</defs>${out.join('')}${mid}`, box: { x: -r, y: -r, w: 2 * r, h: r + low }, small, who };
}

export function poster(focus, o, pics) {
  let [w, h] = FORMATS[o.format]; if (o.sens === 'portrait') [w, h] = [h, w];
  const u = Math.min(w, h) / 100, M = 5 * u, A = (o.modele === 'eventail' ? fanArt : treeArt)(focus, o, pics);
  const who = [...new Set(A.who)], ys = who.filter(p => !(o.discret && p.alive)).flatMap(p => [p.by, p.dy]).filter(Boolean);
  const span = ys.length ? [...new Set([Math.min(...ys), Math.max(...ys)])].join('–') : '';
  // En-tête : le titre et la période, en grand, sur la même ligne si la page le permet
  const T0 = 8.6 * u, need = wide(o.titre, T0, 1) * .97 + wide(span, T0, 1) * .96, z = Math.min(1, (w - 2 * M - 6 * u) / need), one = z >= .68, T = one ? T0 * z : T0, tw = wide(o.titre, T, 1) * .97;
  const s1 = Math.min(T, T * (w - 2 * M) / Math.max(tw, 1)), y1 = M + 2.6 * u + s1 * .74, y2 = one ? y1 : y1 + T;
  const top = y2 + 7.6 * u, foot = h - M, gen = o.modele === 'eventail' ? o.up + 1 : o.up + o.down + 1;
  const area = { x: M, y: top, w: w - 2 * M, h: foot - 5 * u - top }, k = Math.min(area.w / A.box.w, area.h / A.box.h, 2.6 * u / 14 * 1.6);
  const x0 = area.x + (area.w - A.box.w * k) / 2 - A.box.x * k, y0 = area.y + (area.h - A.box.h * k) / 2 - A.box.y * k;
  const f = 1.75 * u, rule = y => `<path d="M${M} ${n1(y)}H${w - M}" stroke="${INK}" stroke-width="${n1(.12 * u)}"/>`;
  const now = new Date().toLocaleDateString('fr', { month: 'long', year: 'numeric' });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="${FONT}" role="img" aria-label="${esc(o.titre)}"><defs><clipPath id="pc" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs><path d="M0 0H${w}V${h}H0Z" fill="#fff"/>
${rule(M)}${say(M, y1, o.titre, s1, { b: 1, a: 'start', ls: -.035 })}${say(one ? w - M : M, y2, span, T, { b: 1, a: one ? 'end' : 'start', f: BLUE, ls: -.045 })}
${say(M, y2 + 3.8 * u, `${who.length} personnes, ${gen} générations`, 2.1 * u, { a: 'start' })}
<g transform="translate(${n1(x0)} ${n1(y0)}) scale(${k.toFixed(5)})">${A.art}</g>
${rule(foot - 2.9 * u)}<rect x="${M}" y="${n1(foot - f * .82)}" width="${n1(f * .85)}" height="${n1(f * .85)}" fill="${INK}"/>${say(M + f * 1.3, foot, 'Homme', f, { a: 'start' })}<circle cx="${n1(M + f * 6)}" cy="${n1(foot - f * .4)}" r="${n1(f * .44)}" fill="${INK}"/>${say(M + f * 6.8, foot, 'Femme', f, { a: 'start' })}${say(w - M, foot, now[0].toUpperCase() + now.slice(1), f, { a: 'end' })}</svg>`;
  return { svg, w, h, pt: A.small * k * 72 / 25.4, who };
}

/* ---------- Photos et fichiers ---------- */
const crops = new Map();
async function crop(id, full) { // carré, cadré comme sur le site
  if (!crops.has(id)) {
    const im = new Image(); im.src = await full(id); await im.decode();
    const w = im.naturalWidth, h = im.naturalHeight, s = Math.min(w, h), c = document.createElement('canvas'), z = c.width = c.height = Math.min(440, s);
    c.getContext('2d').drawImage(im, (w - s) / 2, (h - s) * .22, s, s, 0, 0, z, z); crops.set(id, c.toDataURL('image/jpeg', .88));
  }
  return crops.get(id);
}
async function raster(P0) {
  const mp = matchMedia('(pointer:coarse)').matches ? 16e6 : 36e6, k = Math.min(300 / 25.4, Math.sqrt(mp / (P0.w * P0.h)));
  const c = document.createElement('canvas'); c.width = Math.floor(P0.w * k); c.height = Math.floor(P0.h * k);
  const im = new Image(), url = URL.createObjectURL(new Blob([P0.svg.replace('<svg ', `<svg width="${c.width}" height="${c.height}" `)], { type: 'image/svg+xml' }));
  try { im.src = url; await im.decode(); const g = c.getContext('2d'); g.drawImage(im, 0, 0); await new Promise(r => setTimeout(r, 250)); g.drawImage(im, 0, 0, c.width, c.height); } // Safari charge les portraits au second passage
  finally { URL.revokeObjectURL(url); }
  return c;
}
const blobOf = (c, t, q) => new Promise((ok, ko) => c.toBlob(b => b ? ok(b) : ko(new Error('image')), t, q));
export async function pdf(c, w, h) { // une page, une image : le format exact, sans bibliothèque
  const jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', .93)).arrayBuffer()), W = (w * 72 / 25.4).toFixed(2), H = (h * 72 / 25.4).toFixed(2), enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; }, obj = (i, ...d) => { off[i] = len; put(`${i} 0 obj\n`); d.forEach(put); put('\nendobj\n'); };
  const draw = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`);
  obj(4, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream');
  obj(5, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
  const x = len; put(`xref\n0 6\n0000000000 65535 f \n${off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
function download(b, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); }

/* ---------- Fenêtre d'export ---------- */
export function openPoster(focus, { modele = 'arbre', up = 3, down = 2, full }) {
  const U = Math.max(...ancestors(focus).values()), N = Math.max(...descendants(focus).values());
  const o = { modele: modele === 'eventail' && U ? 'eventail' : 'arbre', up: Math.min(up, U), down: Math.min(down, N), format: 'A3', sens: 'paysage', photos: true, sib: true, discret: false, titre: '' };
  const seg = (n, l, v) => `<fieldset class="seg"><legend class="sr">${n}</legend>${l.map(([a, b]) => `<label><input type="radio" name="p-${n}" value="${a}"${a === v ? ' checked' : ''}><span>${b}</span></label>`).join('')}</fieldset>`;
  const d = dialog(`<div class="po"><form><h2>Exporter l’arbre ${esc(deName(focus.first || focus.name))}</h2>
    ${seg('modele', U ? [['arbre', 'Arbre'], ['eventail', 'Éventail']] : [['arbre', 'Arbre']], o.modele)}
    <label>Titre<input name="titre" maxlength="60" autocomplete="off"></label>
    <div class="p2"><label>Ascendants<select name="up"></select></label><label data-tree>Descendants<select name="down">${Array.from({ length: Math.min(N, 6) + 1 }, (_, i) => `<option${i === o.down ? ' selected' : ''}>${i}</option>`).join('')}</select></label></div>
    <div class="p2"><label>Papier<select name="format">${Object.keys(FORMATS).map(k => `<option${k === o.format ? ' selected' : ''}>${k}</option>`).join('')}</select></label><label>Sens<select name="sens"><option value="paysage">Paysage</option><option value="portrait">Portrait</option></select></label></div>
    <label class="chk"><input type="checkbox" name="photos" checked> Afficher les photos</label><label class="chk" data-tree><input type="checkbox" name="sib" checked> Afficher les frères et sœurs</label><label class="chk"><input type="checkbox" name="discret"> Masquer les dates des vivants</label>
    <p class="tip" role="status"></p>
    <div class="acts"><button type="button" class="btn pri" data-go="pdf">${icon('dl')}Télécharger le PDF</button><button type="button" class="btn" data-go="png">Image</button><button type="button" class="btn" data-go="print">Imprimer</button><button type="button" class="btn" data-close>Fermer</button></div></form>
    <div class="pv" aria-label="Aperçu"><p>Préparation de l’aperçu…</p></div></div>`, 'poster');
  const F0 = $('form', d), el = F0.elements; let own = false, cur = null, turn = 0;
  F0.onsubmit = e => e.preventDefault();
  const gens = () => { const lo = o.modele === 'eventail' ? 1 : 0, hi = Math.min(U, o.modele === 'eventail' ? 7 : 8); o.up = Math.max(lo, Math.min(hi, o.up)); el.up.innerHTML = Array.from({ length: hi - lo + 1 }, (_, i) => `<option${i + lo === o.up ? ' selected' : ''}>${i + lo}</option>`).join(''); $$('[data-tree]', d).forEach(x => x.hidden = o.modele === 'eventail'); };
  const title = () => { if (!own) el.titre.value = o.titre = o.modele === 'eventail' ? 'Les ancêtres ' + deName(focus.first || focus.name) : S.data.title; };
  async function paint() {
    const me = ++turn; let pics = null; cur = null; $$('[data-go]', d).forEach(b => b.disabled = true);
    if (o.photos) {
      pics = new Map(); const L = poster(focus, o, null).who.filter(portrait); let i = 0, ko = 0;
      await Promise.all(Array.from({ length: 6 }, async () => { while (i < L.length && me === turn) { const p = L[i++]; try { pics.set(p.id, await crop(portrait(p), full)); } catch { ko++; } } }));
      if (me !== turn || !d.isConnected) return; if (ko) toast(`${ko} photo${ko > 1 ? 's n’ont' : ' n’a'} pas pu être chargée${ko > 1 ? 's' : ''}`);
    }
    cur = poster(focus, o, pics); const pv = $('.pv', d); pv.innerHTML = cur.svg; pv.firstChild.style.aspectRatio = cur.w + '/' + cur.h;
    $('.tip', d).textContent = cur.pt < 5 ? `Les plus petits textes feront ${cur.pt.toFixed(1).replace('.', ',')} points : difficile à lire. Choisissez un papier plus grand ou moins de générations.` : `Une fois imprimés, les plus petits textes feront ${Math.floor(cur.pt)} points.`;
    $$('[data-go]', d).forEach(b => b.disabled = false);
  }
  let wait; F0.addEventListener('input', e => {
    const t = e.target, n = t.name.replace('p-', ''); if (n === 'titre') own = !!t.value.trim();
    o[n] = t.type === 'checkbox' ? t.checked : ['up', 'down'].includes(n) ? +t.value : t.value; if (n === 'modele') gens(); if (n === 'modele') title();
    clearTimeout(wait); wait = setTimeout(paint, n === 'titre' ? 250 : 0);
  });
  $('.acts', d).onclick = async e => {
    const b = e.target.closest('[data-go]'); if (!b || !cur) return; const k = b.dataset.go, c = cur, name = `arbre-${norm(focus.short).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${o.format.toLowerCase()}`;
    if (k === 'print') {
      $('#pp')?.remove(); const x = document.createElement('div'); x.id = 'pp'; x.innerHTML = `<style>@page{size:${c.w}mm ${c.h}mm;margin:0}</style>${c.svg}`; document.body.append(x); document.documentElement.classList.add('pp');
      addEventListener('afterprint', () => { document.documentElement.classList.remove('pp'); x.remove(); }, { once: true }); setTimeout(print, 100); return;
    }
    const old = b.innerHTML; b.disabled = true; b.textContent = 'Préparation…';
    try { const cv = await raster(c); download(k === 'pdf' ? await pdf(cv, c.w, c.h) : await blobOf(cv, 'image/png'), `${name}.${k}`); toast('Fichier téléchargé'); }
    catch { toast('Le fichier n’a pas pu être créé. Essayez un papier plus petit.'); } finally { b.innerHTML = old; b.disabled = false; }
  };
  gens(); title(); paint();
}
