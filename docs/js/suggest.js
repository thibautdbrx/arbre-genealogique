// Suggestions de la famille : brouillon, aperçu dans l'arbre, envoi chiffré. Rien n'est publié sans validation.
import { S, P, F, load, parents, families, partner, ancestors, fdate, month, years, norm } from './model.js';
import { store, fetchStore } from './crypto.js';
import { deName } from './kin.js';
import { QUESTIONS, questionOf, ask, draw } from './stories.js';
import { $, $$, esc, icon, face, picker, dialog, toast } from './ui.js';

/* ---------- Description, commune au site et à l'application de gestion ---------- */
export const LABEL = { g: 'Prénoms', s: 'Nom de naissance', nick: 'Surnom', sex: 'Sexe', occ: 'Métier', note: 'Anecdote', BIRT: 'Naissance', DEAT: 'Décès' };
const EVT = { BIRT: 'birth', DEAT: 'death' }, SEX = { M: 'Homme', F: 'Femme', U: 'Non précisé' };
const nd = d => Object.fromEntries(['y', 'm', 'd', 'q', 'y2'].map(k => [k, k === 'q' ? d?.q : +d?.[k] || 0]).filter(x => x[1]));
const model = d => { const n = nd(d); return n.y ? n : undefined; };
export function valueText(k, v) {
  if (k === 'sex') return SEX[v] ?? SEX.U; if (!EVT[k]) return v ?? ''; if (!v) return '';
  return [fdate(model(v.date)), v.place?.n].filter(Boolean).join(', ') || (k === 'DEAT' ? 'Date inconnue' : '');
}
/* Valeurs actuelles d'une personne, dans le format des suggestions. */
export function current(p, places = S.data.places) {
  const o = { g: p.g ?? '', s: p.s ?? '', nick: p.nick ?? '', sex: p.sex ?? 'U', occ: p.occ ?? '', note: p.note ?? '' };
  for (const k in EVT) { const e = p.ev.find(x => x.t === EVT[k]); o[k] = e ? { date: nd(e.date), place: { n: e.p != null ? places[e.p].n : '' } } : null; }
  return o;
}
export const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const blank = (k, v) => !v || (EVT[k] && k === 'BIRT' && !model(v.date) && !v.place?.n);
const LINK = { parent: 'parent', spouse: 'conjoint', child: 'enfant', sibling: 'frère ou sœur' };
const full = f => [f?.g || 'Prénom inconnu', f?.s || ''].join(' ').trim();
/* Titre d'un changement. name(id) donne le nom d'une personne, nouvelle ou non. */
export function opTitle(o, name) {
  const rel = o.link && `${LINK[o.link.type]} ${deName(name(o.link.of))}`;
  return o.k === 'add' ? `Nouvelle personne : ${full(o.fields)}${rel ? ', ' + rel : ''}` : o.k === 'edit' ? `Fiche ${deName(name(o.id))}` : o.k === 'photo' ? `Photo ${deName(name(o.id))}` : o.k === 'story' ? `Souvenir sur ${name(o.id)} : ${questionOf(o.q).title.toLocaleLowerCase('fr')}` : `Lien : ${name(o.id)}, ${rel}`;
}

/* ---------- Aperçu : les changements sont appliqués à une copie des données ---------- */
export function applyOps(data, ops) {
  const pp = new Map(data.people.map(p => [p.id, p])), ff = new Map(data.fams.map(f => [f.id, f])), bad = []; let nf = 0;
  const need = id => pp.get(id) ?? (() => { throw new Error('Cette personne n’est plus dans l’arbre.'); })();
  const placeOf = n => { if (!n) return; let i = data.places.findIndex(x => x.n.toLocaleLowerCase('fr') === n.toLocaleLowerCase('fr')); if (i < 0) i = data.places.push({ n }) - 1; return i; };
  const event = (r, t, v) => { let e = r.ev.find(x => x.t === t); if (!v) { r.ev = r.ev.filter(x => x !== e); return; } if (!e) r.ev.push(e = { t }); e.date = model(v.date); e.p = placeOf(v.place?.n); };
  const set = (p, f) => { for (const k in f) if (EVT[k]) event(p, EVT[k], f[k]); else p[k] = f[k] || (k === 'g' || k === 's' ? '' : undefined); };
  const fam = st => { const f = { id: 't' + ++nf, ch: [], ev: [], st }; data.fams.push(f); ff.set(f.id, f); return f; };
  const seat = (f, p) => { const a = p.sex === 'F' ? 'w' : 'h', k = f[a] ? (a === 'h' ? 'w' : 'h') : a; if (f[k]) throw new Error('Cette famille a déjà deux parents.'); f[k] = p.id; p.fams.push(f.id); };
  const up = (id, a, seen = new Set()) => { if (id === a) return true; if (!id || seen.has(id)) return false; seen.add(id); const f = ff.get(pp.get(id)?.famc); return !!f && (up(f.h, a, seen) || up(f.w, a, seen)); };
  function link(l, id, u) {
    const a = need(l.of), b = need(id); if (a === b) throw new Error('Une personne ne peut pas être liée à elle-même.');
    if (l.type === 'parent') {
      if (up(id, l.of)) throw new Error('Impossible : cette personne est un descendant.');
      let f = ff.get(a.famc); if (f && [f.h, f.w].includes(id)) throw new Error('Ce lien existe déjà.');
      if (!f) { f = fam('UNKNOWN'); f.ch.push(a.id); a.famc = f.id; }
      seat(f, b); const g = f.h && f.w && data.fams.find(x => x !== f && [x.h, x.w].includes(f.h) && [x.h, x.w].includes(f.w));
      if (g) { for (const c of f.ch) { g.ch.push(c); pp.get(c).famc = g.id; } for (const i of [f.h, f.w]) { const q = pp.get(i); q.fams = q.fams.filter(x => x !== f.id); } data.fams.splice(data.fams.indexOf(f), 1); ff.delete(f.id); }
    } else if (l.type === 'child' || l.type === 'sibling') {
      if (b.famc) throw new Error('Cette personne a déjà des parents dans l’arbre.');
      let f = l.type === 'sibling' ? ff.get(a.famc) : a.fams.map(i => ff.get(i)).find(x => l.other ? [x.h, x.w].includes(l.other) : !x.h || !x.w);
      if (l.type === 'sibling' && !f) throw new Error('Ajoutez d’abord un parent.');
      if (up(a.id, id) || (f && (up(f.h, id) || up(f.w, id)))) throw new Error('Impossible : cette personne est un ancêtre.');
      if (!f) { f = fam('UNKNOWN'); seat(f, a); } f.ch.push(id); b.famc = f.id;
    } else {
      if (a.fams.some(i => b.fams.includes(i))) throw new Error('Ces deux personnes sont déjà en couple dans l’arbre.');
      const f = fam(u?.st ?? 'MARRIED'); seat(f, a); seat(f, b); if (u?.MARR) event(f, 'marriage', u.MARR);
    }
  }
  for (const o of ops) try {
    if (o.k === 'edit') set(need(o.id), o.fields);
    else if (o.k === 'add') { const p = { id: o.tmp, g: '', s: '', ev: [], ph: [], fams: [], god: [] }; set(p, o.fields); data.people.push(p); pp.set(p.id, p); try { link(o.link, p.id, o.u); } catch (e) { data.people.pop(); pp.delete(p.id); throw e; } }
    else if (o.k === 'link') link(o.link, o.id, o.u);
    else if (o.k === 'story') (need(o.id).qa ??= []).push({ q: o.q, a: o.a, by: o.by });
    else if (o.k === 'photo') { need(o.id).ph.push(o.pid); data.media[o.pid] = { w: o.w, h: o.h, note: o.note || undefined, src: 'data:image/jpeg;base64,' + o.img }; }
  } catch (e) { bad.push({ o, m: e.message }); }
  return bad;
}

/* ---------- Brouillon, gardé chiffré sur l'appareil ---------- */
let base = '', thumbs0 = {}, key = null, ops = [], app = null;
export const ready = () => !!key;
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
async function seal(obj) {
  let d = new TextEncoder().encode(JSON.stringify(obj)), z = 0;
  if (typeof CompressionStream === 'function') { d = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); z = 1; }
  const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, d)), out = new Uint8Array(13 + c.length);
  out[0] = z; out.set(iv, 1); out.set(c, 13); return out;
}
async function unseal(u) {
  let d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(1, 13) }, key, u.slice(13));
  if (u[0]) d = await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return JSON.parse(new TextDecoder().decode(d));
}
/* À l'ouverture : text est le JSON déchiffré de l'arbre. */
export async function init(text, hooks) {
  app = hooks; base = text; thumbs0 = S.thumbs; ops = []; key = null; const k = S.data.sug; if (!k) return;
  key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(k), c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const d = await fetchStore('draft'); if (d) try { ops = await unseal(d); } catch { } if (!ops.length) return;
  const n = prune(); if (ops.length) refresh(); if (n) { await kept(); setTimeout(() => toast('Vos suggestions déjà dans l’arbre ont été retirées du brouillon'), 600); }
}
function refresh() { // recharge le modèle avec les changements en attente
  const data = JSON.parse(base), bad = applyOps(data, ops), me = S.me?.id;
  if (bad.length) ops = ops.filter(o => !bad.some(b => b.o === o));
  S.thumbs = { ...thumbs0 }; for (const o of ops) if (o.k === 'photo') S.thumbs[o.pid] = o.img;
  load(data); S.me = P.get(me) ?? null; return bad;
}
const kept = async () => store('draft', ops.length ? await seal(ops) : undefined);
async function commit(next, id) { // refuse le changement s'il ne peut pas s'appliquer
  const old = ops; ops = next; const n = ops.length, bad = refresh();
  if (bad.length && ops.length < n) { const m = bad[0].m; ops = old; refresh(); throw new Error(m); }
  await kept(); app.render(id); bar();
}
const nameOf = id => P.get(id)?.name ?? 'personne inconnue';
const count = () => `${ops.length} changement${ops.length > 1 ? 's' : ''}`;
export function bar() { // rappel permanent : ce que l'on voit n'est pas encore publié
  $('#sug')?.remove(); document.body.classList.toggle('draft', !!ops.length); if (!ops.length) return;
  const b = document.createElement('div'), ids = [...new Set(ops.flatMap(o => [o.tmp ?? o.id]))]; b.id = 'sug'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Votre suggestion');
  b.innerHTML = `<style>${ids.map(i => `.card[data-p="${CSS.escape(i)}"]`).join()}{outline:3px solid var(--blue)}</style><p><b>Aperçu de votre suggestion</b><span>${count()}, visible${ops.length > 1 ? 's' : ''} par vous seul pour l’instant</span></p><button class="btn" data-l>Voir la liste</button><button class="btn pri" data-s>Envoyer</button>`;
  $('#app').append(b); $('[data-l]', b).onclick = review; $('[data-s]', b).onclick = send;
}

/* ---------- Formulaires ---------- */
const Q = [['', 'Exacte'], ['ABT', 'Vers'], ['BEF', 'Avant'], ['AFT', 'Après'], ['BET', 'Entre']];
const dateIn = (k, d = {}, l = 'Date') => `<fieldset data-date="${k}"><legend>${l}</legend><div class="sd"><select aria-label="Précision">${(['CAL', 'EST'].includes(d.q) ? [...Q, [d.q, 'Calculée']] : Q).map(x => `<option value="${x[0]}"${x[0] === (d.q ?? '') ? ' selected' : ''}>${x[1]}</option>`).join('')}</select><input inputmode="numeric" maxlength="2" placeholder="Jour" aria-label="Jour" value="${esc(d.d)}"><select aria-label="Mois"><option value="">Mois</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}"${d.m === i + 1 ? ' selected' : ''}>${month(i + 1)}</option>`).join('')}</select><input inputmode="numeric" maxlength="4" placeholder="Année" aria-label="Année" value="${esc(d.y)}"><input class="y2" inputmode="numeric" maxlength="4" placeholder="et…" aria-label="Deuxième année" value="${esc(d.y2)}"${d.q === 'BET' ? '' : ' hidden'}></div></fieldset>`;
function readDate(k, r) {
  const [q, d, m, y, y2] = $$(`[data-date="${k}"] select,[data-date="${k}"] input`, r).map(x => x.value.trim()); if (!d && !m && !y) return {};
  const Y = +y, M = +m, D = +d; if (!Number.isInteger(Y) || Y < 100 || Y > new Date().getFullYear() + 1) throw new Error('Indiquez une année valide, par exemple 1954.');
  if (d && !m) throw new Error('Indiquez le mois, ou retirez le jour.'); if (d && !(D > 0 && new Date(Date.UTC(2000 + Y % 400, M - 1, D)).getUTCDate() === D)) throw new Error('Cette date n’existe pas dans le calendrier.');
  if (q === 'BET' && !(+y2 >= Y)) throw new Error('Pour « entre », indiquez une deuxième année plus tardive.');
  return nd({ q, d, m, y, y2: q === 'BET' ? y2 : 0 });
}
const txt = (k, l, v, x = '') => `<label>${l}<input data-k="${k}" value="${esc(v)}" autocomplete="off" maxlength="200" ${x}></label>`;
const lieu = (k, v) => txt(k, 'Lieu', v, 'list="slieux"');
const fieldsHtml = c => `<datalist id="slieux">${[...new Set(S.data.places.map(x => x.n))].sort((a, b) => a.localeCompare(b, 'fr')).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
  <div class="s2">${txt('g', 'Prénoms', c.g)}${txt('s', 'Nom de naissance', c.s)}<label>Sexe<select data-k="sex">${Object.entries(SEX).map(x => `<option value="${x[0]}"${x[0] === c.sex ? ' selected' : ''}>${x[1]}</option>`).join('')}</select></label>${txt('occ', 'Métier', c.occ)}</div>
  <h3>Naissance</h3><div class="s2">${dateIn('BIRT', c.BIRT?.date)}${lieu('pBIRT', c.BIRT?.place.n)}</div>
  <h3>Décès</h3><label class="chk"><input type="checkbox" data-dead${c.DEAT ? ' checked' : ''}> Cette personne est décédée</label><div class="s2" data-dbox${c.DEAT ? '' : ' hidden'}>${dateIn('DEAT', c.DEAT?.date)}${lieu('pDEAT', c.DEAT?.place.n)}</div>
  <h3>Pour mieux la connaître</h3>${txt('nick', 'Surnom', c.nick)}<label>Anecdote<textarea data-k="note" rows="4" maxlength="5000">${esc(c.note)}</textarea></label>`;
function readFields(d) {
  const v = k => $(`[data-k="${k}"]`, d).value.trim().replace(/[ \t]+/g, ' '), ev = k => ({ date: readDate(k, d), place: { n: v('p' + k).replace(/,/g, ' ') } });
  const o = { g: v('g'), s: v('s').toLocaleUpperCase('fr'), nick: v('nick'), sex: v('sex'), occ: v('occ'), note: v('note'), BIRT: ev('BIRT'), DEAT: $('[data-dead]', d).checked ? ev('DEAT') : null };
  if (blank('BIRT', o.BIRT)) o.BIRT = null; return o;
}
const photoField = `<label class="drop2"><input type="file" class="sr" accept="image/*" data-file><span data-fl>${icon('photo')}Ajouter une photo</span></label>`;
function live(d) { // réactions communes aux formulaires ; renvoie l'accès à la photo choisie
  let pic = null; const fl = $('[data-fl]', d);
  d.addEventListener('change', async e => {
    const t = e.target, b = t.closest('.sd'); if (b && t === b.firstElementChild) $('.y2', b).hidden = t.value !== 'BET';
    if ('dead' in t.dataset) $('[data-dbox]', d).hidden = !t.checked;
    if ('file' in t.dataset && t.files[0]) { fl.textContent = 'Préparation…'; try { pic = await shrink(t.files[0]); fl.innerHTML = `<img src="data:image/jpeg;base64,${pic.img}" alt="Photo choisie">Changer la photo`; } catch { pic = null; fl.innerHTML = 'Cette photo n’est pas lisible ici. Essayez une image JPEG ou PNG.'; } }
  });
  return () => pic;
}
async function shrink(file) { // réduite, et sans les données GPS de l'original
  const im = new Image(), u = URL.createObjectURL(file);
  try {
    im.src = u; await im.decode(); const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise((ok, ko) => c.toBlob(x => x ? ok(x) : ko(new Error('image')), 'image/jpeg', .84)); return { img: b64(new Uint8Array(await b.arrayBuffer())), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(u); }
}
const photoOp = (id, x, note) => ({ k: 'photo', id, pid: 'np' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36), nm: nameOf(id), note: note || '', ...x });
function submit(d, fn) {
  const f = $('form', d), err = $('.err', d); f.onsubmit = async e => { e.preventDefault(); err.textContent = ''; const b = $('.pri', f); b.disabled = true; try { await fn(); d.close(); toast('Ajouté à votre suggestion'); } catch (x) { err.textContent = x.message; } b.disabled = false; };
}
const acts = l => `<p class="err" role="alert"></p><div class="acts"><button class="btn pri">${l}</button><button type="button" class="btn" data-close>Annuler</button></div>`;

/* Menu ouvert depuis une fiche */
export function propose(p, message) {
  const kin = [['parent', 'Un parent', parents(p).length < 2], ['spouse', 'Un conjoint', true], ['child', 'Un enfant', true], ['sibling', 'Un frère ou une sœur', parents(p).length > 0]].filter(x => x[2]);
  const d = dialog(`<h2>Compléter la fiche ${esc(deName(p.first || p.name))}</h2><p>Vos changements s’affichent d’abord chez vous. Une fois envoyés, la personne qui tient l’arbre les vérifie avant de les publier.</p>
    <div class="sm"><button data-a="edit">${icon('pen')}Corriger ou compléter ses informations</button><button data-a="photo">${icon('photo')}Ajouter une photo</button><button data-a="flash">${icon('play')}Raconter des souvenirs</button></div><h3>Ajouter dans sa famille</h3><div class="sm">${kin.map(x => `<button data-a="${x[0]}">${icon('plus')}${x[1]}</button>`).join('')}</div>
    <div class="acts"><button class="btn" data-a="msg">Écrire un message</button><button class="btn" data-close>Fermer</button></div>`, 'mid sug');
  d.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close(); a === 'edit' ? edit(p) : a === 'photo' ? addPhoto(p) : a === 'flash' ? flash(p) : a === 'msg' ? message() : relative(p, a); });
}
function edit(p) {
  const mine = ops.find(o => o.k === 'add' && o.tmp === p.id), raw = !mine && JSON.parse(base), src = raw && raw.people.find(x => x.id === p.id), orig = src && current(src, raw.places);
  const d = dialog(`<h2>${esc(p.name)}</h2><form>${fieldsHtml(current(p))}${acts('Voir le résultat')}</form>`, 'sug wide'); live(d);
  submit(d, async () => {
    const f = readFields(d); if (!f.g && !f.s) throw new Error('Indiquez au moins un prénom ou un nom.');
    if (mine) return commit(ops.map(o => o === mine ? { ...o, sids: undefined, fields: Object.fromEntries(Object.entries(f).filter(x => x[0] === 'sex' || !blank(...x))) } : o), p.id);
    const ch = Object.keys(f).filter(k => !same(f[k], orig[k])), rest = ops.filter(o => !(o.k === 'edit' && o.id === p.id));
    if (!ch.length && rest.length === ops.length) throw new Error('Vous n’avez rien modifié.');
    await commit(ch.length ? [...rest, { k: 'edit', id: p.id, nm: [src.g, src.s].join(' '), fields: Object.fromEntries(ch.map(k => [k, f[k]])), was: Object.fromEntries(ch.map(k => [k, orig[k]])) }] : rest, p.id);
  });
}
function addPhoto(p) {
  const d = dialog(`<h2>Photo ${esc(deName(p.first || p.name))}</h2><form>${photoField}<label>Légende<input data-cap maxlength="200" autocomplete="off" placeholder="Occasion, lieu, personnes présentes"></label>${acts('Voir le résultat')}</form>`, 'mid sug'), pic = live(d);
  submit(d, async () => { if (!pic()) throw new Error('Choisissez d’abord une photo.'); await commit([...ops, photoOp(p.id, pic(), $('[data-cap]', d).value.trim())], p.id); });
}
const TITLE = { parent: 'Ajouter un parent', spouse: 'Ajouter un conjoint', child: 'Ajouter un enfant', sibling: 'Ajouter un frère ou une sœur' };
function relative(p, type) {
  const fs = families(p), pa = parents(p), other = type === 'child' && fs.length === 1 && partner(fs[0], p), dad = p.sex === 'M' ? p : other;
  const s = type === 'sibling' ? p.s : type === 'child' ? (dad?.s ?? '') : type === 'parent' && !pa.some(q => q.sex === 'M') ? p.s : '', opp = q => q?.sex === 'M' ? 'F' : q?.sex === 'F' ? 'M' : 'U';
  const sex = type === 'parent' && pa[0] ? opp(pa[0]) : type === 'parent' ? 'M' : type === 'spouse' ? opp(p) : 'U';
  const d = dialog(`<h2>${TITLE[type]} ${esc(deName(p.first || p.name).replace(/^de /, 'à ').replace(/^d’/, 'à '))}</h2>
    <form>${type === 'child' && fs.length ? `<label>Autre parent<select data-fam>${fs.map(f => `<option value="${partner(f, p)?.id ?? ''}">${esc(partner(f, p)?.name ?? 'Non indiqué')}</option>`).join('')}${fs.every(f => partner(f, p)) ? '<option value="">Une autre personne</option>' : ''}</select></label>` : ''}
    <details><summary class="lnk">Cette personne est déjà dans l’arbre</summary><div class="pk"></div></details>${fieldsHtml({ g: '', s, sex, nick: '', occ: '', note: '', BIRT: null, DEAT: null })}
    ${type === 'spouse' ? `<h3>Leur union</h3><div class="s2"><label>Situation<select data-st><option value="MARRIED">Mariés</option><option value="COMMON_LAW">En couple</option><option value="SEPARATED">Séparés</option><option value="DIVORCED">Divorcés</option></select></label></div><div class="s2">${dateIn('MARR', {}, 'Date du mariage')}${lieu('pMARR', '')}</div>` : ''}
    <h3>Photo</h3>${photoField}<p class="dup" aria-live="polite"></p>${acts('Voir le résultat')}</form>`, 'sug wide'), pic = live(d);
  const link = () => { const o = $('[data-fam]', d)?.value; return { type, of: p.id, ...(o ? { other: o } : {}) }; };
  const union = () => { if (type !== 'spouse') return {}; const date = readDate('MARR', d), n = $('[data-k=pMARR]', d).value.trim().replace(/,/g, ' '); return { u: { st: $('[data-st]', d).value, ...(date.y || n ? { MARR: { date, place: { n } } } : {}) } }; };
  picker($('.pk', d), { label: 'Choisir cette personne', onPick: async q => { try { await commit([...ops, { k: 'link', id: q.id, nm: q.name, link: link(), ...union() }], p.id); d.close(); toast('Ajouté à votre suggestion'); } catch (e) { $('.err', d).textContent = e.message; $('.err', d).scrollIntoView({ block: 'center' }); } } });
  $('form', d).addEventListener('input', () => { const v = k => norm($(`[data-k=${k}]`, d).value.trim()), g = v('g').split(' ')[0], n = v('s'), h = g && n ? [...P.values()].filter(q => norm(q.s) === n && norm(q.g).split(' ')[0] === g).slice(0, 3) : []; $('.dup', d).textContent = h.length ? `Déjà dans l’arbre : ${h.map(q => q.name + (years(q) ? ` (${years(q)})` : '')).join(', ')}. S’il s’agit de la même personne, choisissez-la en haut de ce formulaire.` : ''; });
  submit(d, async () => {
    const f = readFields(d); if (!f.g && !f.s) throw new Error('Indiquez au moins un prénom ou un nom.');
    const tmp = 'n' + (Math.max(0, ...ops.filter(o => o.tmp).map(o => +o.tmp.slice(1))) + 1), fields = Object.fromEntries(Object.entries(f).filter(x => x[0] === 'sex' || !blank(...x)));
    await commit([...ops, { k: 'add', tmp, nm: nameOf(p.id), fields, link: link(), ...union() }, ...(pic() ? [{ ...photoOp(p.id, pic()), id: tmp, nm: full(fields) }] : [])], tmp);
  });
}

/* ---------- Questionnaire flash ---------- */
export function flash(p) {
  const seen = new Set(), got = new Map(); let list = [], i = 0, saved = false;
  const d = dialog('<div class="fl"></div>', 'sug mid flash'), box = $('.fl', d), who = p.first || 'cette personne';
  const keep = () => { const t = $('textarea', d), q = list[i]; if (!t || !q) return; const v = t.value.trim(); v ? got.set(q.k, v) : got.delete(q.k); };
  const save = async () => { // rien n'est perdu si l'on ferme en cours de route
    if (saved) return; saved = true; if (!got.size) return;
    const by = S.me?.name ?? '', mine = o => o.k === 'story' && o.id === p.id && got.has(o.q);
    await commit([...ops.filter(o => !mine(o)), ...[...got].map(([q, a]) => ({ k: 'story', id: p.id, nm: p.name, q, a, by }))], p.id); toast(got.size > 1 ? `${got.size} souvenirs ajoutés à votre suggestion` : 'Souvenir ajouté à votre suggestion');
  };
  const more = () => { list = draw(p, seen); list.forEach(q => seen.add(q.k)); i = 0; list.length ? show() : end(); };
  function show() {
    const q = list[i];
    box.innerHTML = `<div class="fp" role="progressbar" aria-label="Avancement" aria-valuemin="1" aria-valuemax="${list.length}" aria-valuenow="${i + 1}">${list.map((_, n) => `<i${n <= i ? ' class="on"' : ''}></i>`).join('')}</div><p>Question ${i + 1} sur ${list.length} · ${esc(who)}</p><h2 id="fq">${esc(ask(q, p, S.me))}</h2><textarea rows="5" maxlength="4000" aria-labelledby="fq" placeholder="Quelques mots suffisent">${esc(got.get(q.k))}</textarea>
      <div class="acts"><button class="btn pri" data-n>${i + 1 < list.length ? 'Suivante' : 'Terminer'}</button><button class="btn" data-p2>Je ne sais pas</button>${i ? '<button class="btn" data-b>Précédente</button>' : ''}</div><button class="lnk" data-close>Arrêter ici</button>`;
    $('textarea', d).focus();
  }
  function end() {
    const n = got.size, left = seen.size < QUESTIONS.length; i = -1;
    box.innerHTML = `<h2>${n ? 'Merci !' : 'Pas de réponse cette fois'}</h2><p>${n ? `${n} réponse${n > 1 ? 's' : ''} sur ${esc(who)}. Vous pouvez continuer, ou voir le résultat puis l’envoyer.` : 'Vous pouvez essayer d’autres questions, ou revenir plus tard.'}</p><div class="acts">${n ? '<button class="btn pri" data-close>Voir le résultat</button>' : ''}${left ? `<button class="btn" data-more>Encore 6 questions</button>` : ''}${n ? '' : '<button class="btn" data-close>Fermer</button>'}</div>`;
    $('button', box).focus();
  }
  const next = () => ++i < list.length ? show() : end();
  d.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset; if ('n' in D) { keep(); next(); } else if ('p2' in D) { got.delete(list[i].k); next(); } else if ('b' in D) { keep(); i--; show(); } else if ('more' in D) more(); });
  d.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && i >= 0) { keep(); next(); } });
  d.addEventListener('close', () => { if (i >= 0) keep(); save(); });
  more();
}

/* ---------- Liste et envoi ---------- */
export function opBody(o) {
  if (o.k === 'photo') return `<img src="data:image/jpeg;base64,${esc(o.img)}" alt="">${o.note ? `<p>${esc(o.note)}</p>` : ''}`;
  if (o.k === 'story') return `<p class="ans">${esc(o.a)}</p>`;
  const l = Object.keys(LABEL).filter(k => o.fields && k in o.fields && (o.k === 'edit' || !blank(k, o.fields[k])) && !(o.k === 'add' && (k === 'g' || k === 's'))).map(k => `<dt>${LABEL[k]}</dt><dd>${o.k === 'edit' && valueText(k, o.was?.[k]) ? `<del>${esc(valueText(k, o.was[k]))}</del> ` : ''}${esc(valueText(k, o.fields[k])) || 'Effacé'}</dd>`);
  if (o.u) l.push(`<dt>Union</dt><dd>${esc(unionText(o.u))}</dd>`); return l.length ? `<dl>${l.join('')}</dl>` : '';
}
export const unionText = u => [{ MARRIED: 'Mariés', COMMON_LAW: 'En couple', SEPARATED: 'Séparés', DIVORCED: 'Divorcés' }[u.st], u.MARR && [fdate(model(u.MARR.date)), u.MARR.place?.n].filter(Boolean).join(', ')].filter(Boolean).join(', ');
function without(o) { // une personne retirée emporte ce qui dépend d'elle
  const gone = new Set([o]); let n; do { n = gone.size; for (const x of ops) for (const g of [...gone]) if (g.k === 'add' && (x.id === g.tmp || x.link?.of === g.tmp || x.link?.other === g.tmp)) gone.add(x); } while (gone.size > n); return ops.filter(x => !gone.has(x));
}
function review() {
  const d = dialog(`<h2>Votre suggestion</h2><ul class="sl">${ops.map((o, i) => `<li><div><b>${esc(opTitle(o, nameOf))}</b>${opBody(o)}</div><button class="ib" data-r="${i}" aria-label="Retirer ce changement" title="Retirer">${icon('x')}</button></li>`).join('')}</ul><div class="acts"><button class="btn pri" data-s>Envoyer</button><button class="btn" data-close>Continuer</button><button class="btn" data-z>Tout effacer</button></div>`, 'sug wide');
  d.addEventListener('click', async e => {
    const r = e.target.closest('[data-r]'); if (r) { d.close(); await commit(without(ops[r.dataset.r])); if (ops.length) review(); }
    else if (e.target.closest('[data-s]')) { d.close(); send(); }
    else if (e.target.closest('[data-z]')) { const n = ops.length; d.close(); if (confirm(`Effacer ${n > 1 ? 'ces ' + n + ' changements' : 'ce changement'} ?`)) { await commit([]); toast('Suggestion effacée'); } }
  });
}
const LIMIT = 1500; // au-delà, certaines messageries coupent le texte d'un lien e-mail
function send() {
  const to = S.data.contact, d = dialog(`<h2>Envoyer votre suggestion</h2><form><label>Votre nom<input data-w required maxlength="80" autocomplete="name" value="${esc(S.me?.name)}"></label><label>Un mot pour accompagner<textarea data-m rows="3" maxlength="2000" placeholder="D’où vient l’information ?"></textarea></label>${acts('Préparer l’e-mail')}</form>`, 'mid sug');
  $('form', d).onsubmit = async e => {
    e.preventDefault(); const who = $('[data-w]', d).value.trim(), b = $('.pri', d); if (!who) return; b.disabled = true; b.textContent = 'Préparation…';
    const id = b64(crypto.getRandomValues(new Uint8Array(12))).replace(/[+/]/g, 'x'), slim = ops.map(({ sids, no, ...o }) => o);
    const raw = b64(await seal({ v: 1, id, at: new Date().toISOString(), from: who, msg: $('[data-m]', d).value.trim(), ops: slim })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    d.close(); ship(`[[ARBRE1:${raw}]]`, to, id);
  };
}
/* Un site ne peut pas joindre de fichier à un e-mail : sans photo tout tient dans le texte, sinon le fichier est partagé ou enregistré. */
const WEBMAIL = [['Gmail', (t, s, b) => `https://mail.google.com/mail/?view=cm&fs=1&to=${t}&su=${s}&body=${b}`], ['Outlook.com', (t, s, b) => `https://outlook.live.com/mail/0/deeplink/compose?to=${t}&subject=${s}&body=${b}`], ['Yahoo Mail', (t, s, b) => `https://compose.mail.yahoo.com/?to=${t}&subject=${s}&body=${b}`]];
function ship(code, to, id) {
  const n = new Date(), z = v => String(v).padStart(2, '0'), name = `suggestion-arbre-${n.getFullYear()}-${z(n.getMonth() + 1)}-${z(n.getDate())}-${z(n.getHours())}${z(n.getMinutes())}.txt`, short = code.length <= LIMIT;
  const file = new File([`Suggestion pour l’arbre de famille. À ouvrir dans l’application de gestion.\n\n${code}\n`], name, { type: 'text/plain' }), coarse = matchMedia('(pointer:coarse)').matches, can = !short && navigator.canShare?.({ files: [file] });
  const hello = `Bonjour,\n\nVoici ma suggestion pour l’arbre de famille (${count()}).`, body = short ? `${hello}\n\n${code}\n` : `${hello}\n\nLe fichier ${name} est joint à ce message.\n`, enc = [to || '', 'Suggestion pour l’arbre de famille', body].map(encodeURIComponent);
  const get = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); };
  const copyTo = async () => { try { await navigator.clipboard.writeText(to); return true; } catch { return false; } };
  const mails = `<div class="sm"><button data-app>${icon('mail')}Mon application de messagerie</button>${coarse ? '' : WEBMAIL.map((w, i) => `<button data-web="${i}">${icon('mail')}${w[0]}</button>`).join('')}</div>`;
  const share = `<button class="btn pri" data-h>${icon('share')}Envoyer avec le fichier joint</button>${to ? `<p>L’adresse <b>${esc(to)}</b> est copiée : collez-la comme destinataire.</p>` : ''}`;
  const d = dialog(`<h2>Envoyer par e-mail</h2>${short ? `<p>Choisissez votre messagerie. L’e-mail s’ouvre déjà rempli : cliquez sur Envoyer, sans modifier le texte codé.</p>${mails}`
    : can && coarse ? share : `${can ? share + '<h3>Ou depuis votre messagerie</h3>' : ''}<p>L’e-mail s’ouvre déjà rempli et le fichier s’enregistre dans vos téléchargements. Glissez-le dans l’e-mail, puis envoyez.</p>${mails}`}
    <p class="to">${to ? `Destinataire : <b>${esc(to)}</b> <button class="lnk" data-c>Copier l’adresse</button><br>` : 'Envoyez l’e-mail à la personne qui tient l’arbre.<br>'}<button class="lnk" data-f>Enregistrer seulement le fichier</button></p><p>Le contenu est chiffré : seule la famille peut le lire.</p><div class="acts"><button class="btn" data-close>Fermer</button></div>`, 'mid sug');
  const gone = async () => { ops = ops.map(({ no, ...o }) => ({ ...o, sids: [...new Set([...(o.sids ?? []), id])] })); await kept(); d.close(); sent(() => ship(code, to, id), !short && !can && name); };
  d.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if ('app' in D || D.web) { // la fenêtre s'ouvre avant le téléchargement, sinon le navigateur la bloque
      if (D.web) window.open(WEBMAIL[D.web][1](...enc), '_blank', 'noopener'); if (!short) get();
      if ('app' in D) setTimeout(() => { location.href = `mailto:${enc[0]}?subject=${enc[1]}&body=${enc[2]}`; }, short ? 0 : 400); gone();
    } else if ('h' in D) {
      if (to) copyTo(); try { await navigator.share({ files: [file], title: 'Suggestion pour l’arbre de famille', text: hello }); gone(); } catch (x) { if (x.name !== 'AbortError') { get(); toast('Le partage n’est pas possible ici : le fichier est enregistré.'); } }
    } else if ('f' in D) { get(); gone(); } else if ('c' in D) toast(await copyTo() ? 'Adresse copiée' : to);
  });
}
/* Demande si l'e-mail est parti, pour ne pas garder un brouillon en double de l'arbre mis à jour. */
function sent(again, file) {
  const d = dialog(`<h2>Votre suggestion est-elle partie ?</h2>${file ? `<p>N’oubliez pas de glisser le fichier <b>${esc(file)}</b> dans l’e-mail avant de l’envoyer.</p>` : ''}<p>Si oui, elle quitte votre brouillon pour ne pas apparaître en double. Elle reviendra dans l’arbre une fois acceptée.</p><div class="acts"><button class="btn pri" data-y>Oui, c’est envoyé</button>${again ? '<button class="btn" data-a>Rouvrir l’e-mail</button>' : ''}<button class="btn" data-n>Pas encore</button></div>`, 'mid sug');
  d.addEventListener('click', async e => {
    const D = e.target.closest('button')?.dataset; if (!D) return;
    if ('y' in D) { d.close(); await commit(unsent()); toast('Merci pour votre aide !'); }
    else if ('a' in D) { d.close(); again(); } else if ('n' in D) { d.close(); ops = ops.map(o => o.sids ? { ...o, no: 1 } : o); await kept(); }
  });
}
/* Ce qui n'est pas encore envoyé reste, avec les personnes déjà envoyées dont cela dépend. */
function unsent() {
  const keep = new Set(ops.filter(o => !o.sids)); let n;
  do { n = keep.size; const need = new Set([...keep].flatMap(o => [o.id, o.link?.of, o.link?.other])); for (const o of ops) if (o.k === 'add' && need.has(o.tmp)) keep.add(o); } while (keep.size > n);
  return ops.filter(o => keep.has(o)).map(o => o.sids ? { ...o, no: 1 } : o);
}
export function remind() { if (ops.some(o => o.sids && !o.no) && !$('dialog')) sent(); }
/* Retire du brouillon ce que l'arbre contient déjà ; les ajouts acceptés prennent leur numéro définitif. */
function prune() {
  const done = S.data.done ?? {}, map = {}, n = ops.length, nm = (g, s) => norm([g, s].join(' ')).trim(), KIN = { parent: parents, spouse: p => families(p).map(f => partner(f, p)).filter(Boolean), child: p => families(p).flatMap(f => f.ch.map(i => P.get(i))).filter(Boolean), sibling: p => (F.get(p.famc)?.ch ?? []).map(i => P.get(i)).filter(q => q && q !== p) };
  for (const o of ops) for (const i of o.sids ?? []) if (done[i]) Object.assign(map, done[i]);
  const at = i => map[i] ?? i, out = [];
  for (const o0 of ops) {
    const o = { ...o0, ...(o0.id ? { id: at(o0.id) } : {}), ...(o0.link ? { link: { ...o0.link, of: at(o0.link.of), ...(o0.link.other ? { other: at(o0.link.other) } : {}) } } : {}) };
    if (o.sids?.some(i => done[i])) continue; const p = P.get(o.id), a = o.link && P.get(o.link.of);
    if (o.k === 'edit' && p) { const c = current(p); if (Object.keys(o.fields).every(k => same(o.fields[k] || null, c[k] || null))) continue; }
    else if (o.k === 'story' && p?.qa?.some(x => x.q === o.q && x.a === o.a)) continue;
    else if (o.k === 'photo' && p?.ph.some(i => S.data.media[i].w === o.w && S.data.media[i].h === o.h && (S.data.media[i].note ?? '') === o.note)) continue;
    else if (o.k === 'link' && a && p && KIN[o.link.type](a).includes(p)) continue;
    else if (o.k === 'add' && a) { const q = KIN[o.link.type](a).find(q => nm(q.g, q.s) === nm(o.fields.g, o.fields.s)); if (q) { map[o.tmp] = q.id; continue; } }
    out.push(o);
  }
  ops = out; return n - out.length;
}
