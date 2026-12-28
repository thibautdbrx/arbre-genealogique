import { S, P, F, load, search, norm, parents, children, spouses, families, partner, siblings, halfSiblings, ancestors, descendants, kids, wed, fdate, month, years, age, fage, place, e as fe, cmpDate, father, mother } from './model.js';
import { deriveKey, fetchOpen, saveKey, loadKey, forgetKey } from './crypto.js';
import { relation, toYou, toOther, step, deName } from './kin.js';
import { $, $$, esc, icon, face, thumb, portrait, photo, row, toast, picker, dialog } from './ui.js';
import { PanZoom } from './pz.js';
import { layout, draw, fan } from './tree.js';
import { SlippyMap } from './map.js';
import { openPoster } from './poster.js';
import { init as openDraft, ready, propose, bar, flash, remind } from './suggest.js';
import { THEMES, questionOf, byTheme } from './stories.js';

const LS = { get: k => { try { return localStorage.getItem('arbre.' + k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem('arbre.' + k) : localStorage.setItem('arbre.' + k, v); } catch { } } };
const app = $('#app'), dec = b => JSON.parse(new TextDecoder().decode(b));
const all = () => [...P.values()], known = p => p.g && p.s;
const pl = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;
const cap = s => s && s[0].toUpperCase() + s.slice(1);
const byName = (a, b) => (a.s || 'zzz').localeCompare(b.s || 'zzz', 'fr') || a.g.localeCompare(b.g, 'fr');

/* ================= Ouverture ================= */
let meta;
async function unlock(key) {
  const [t, th] = await Promise.all([fetchOpen(key, 'data/tree.bin'), fetchOpen(key, 'data/thumbs.bin')]);
  const text = new TextDecoder().decode(t);
  S.key = key; S.thumbs = dec(th); load(JSON.parse(text)); S.me = P.get(LS.get('me')) ?? null;
  await openDraft(text, { render: id => { cur.v = null; if (id && parse().p !== id) { const n = parse(); go(url(n.v, n.a, id)); } else route(); } }).catch(() => { });
}
async function boot() {
  if ('serviceWorker' in navigator && !/^(localhost|127\.)/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => { });
  if (!crypto?.subtle) { app.innerHTML = '<p class="boot">Ouvrez ce site avec une adresse commençant par https:// pour qu’il puisse déchiffrer l’arbre.</p>'; return; }
  try { meta = await (await fetch('data/meta.json')).json(); } catch { app.innerHTML = '<p class="boot">Les données de l’arbre sont introuvables. Vérifiez votre connexion, puis rechargez la page.</p>'; return; }
  const k = await loadKey();
  if (k) try { await unlock(k); return start(); } catch (err) { if (err.name === 'OperationError') await forgetKey(); }
  lock();
}
function lock() {
  app.innerHTML = `<main class="lock"><div class="shapes" aria-hidden="true"><i class="sq"></i><i class="ci"></i><i class="ln"></i><i class="ch"></i></div>
    <form><h1>Arbre de famille</h1><p>Cet arbre est réservé à la famille. Entrez le mot de passe qui vous a été transmis.</p>
    <label for="pw">Mot de passe familial</label><input id="pw" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" required aria-describedby="pwe">
    <p id="pwe" class="err" role="alert"></p>
    <label class="chk"><input type="checkbox" id="show"> Afficher le mot de passe</label>
    <label class="chk"><input type="checkbox" id="keep" checked> Rester connecté sur cet appareil</label>
    <button class="btn pri">Ouvrir l’arbre</button></form></main>`;
  const f = $('form'), pw = $('#pw'); pw.focus();
  $('#show').onchange = ev => pw.type = ev.target.checked ? 'text' : 'password';
  f.onsubmit = async ev => {
    ev.preventDefault(); const b = $('.btn', f); b.disabled = true; b.textContent = 'Ouverture…'; $('#pwe').textContent = '';
    try { const k = await deriveKey(pw.value, meta); await unlock(k); if ($('#keep').checked) await saveKey(k); start(true); }
    catch (err) { $('#pwe').textContent = err.name === 'OperationError' ? 'Ce mot de passe ne correspond pas. Vérifiez l’orthographe des mots ; les majuscules et les accents ne comptent pas.' : 'L’arbre n’a pas pu être chargé. Vérifiez votre connexion et réessayez.'; b.disabled = false; b.textContent = 'Ouvrir l’arbre'; pw.focus(); }
  };
}

/* ================= Navigation ================= */
const NAV = [['', 'Accueil', 'home'], ['arbre', 'Arbre', 'tree'], ['famille', 'Personnes', 'people'], ['photos', 'Photos', 'photo'], ['souvenirs', 'Souvenirs', 'book'], ['dates', 'Dates', 'cal'], ['carte', 'Carte', 'map'], ['parente', 'Parenté', 'link'], ['jeu', 'Jeu', 'play'], ['chiffres', 'Chiffres', 'chart'], ['completer', 'À compléter', 'pen']];
const DESC = { arbre: 'Remontez les générations', famille: 'Toutes les personnes, avec filtres', photos: 'Tous les portraits', souvenirs: 'Anecdotes et histoires de famille', dates: 'Anniversaires et souvenirs', carte: 'Les villages de la famille', parente: 'Qui est qui pour qui ?', jeu: 'Reconnaissez-vous tout le monde ?', chiffres: 'Prénoms, métiers, longévité', completer: 'Les informations manquantes' };
let cur = {}, cleanup = null, lastFocus = null, started = false;
export const url = (v = cur.v, a = cur.a, p) => '#/' + v + (a ? '/' + a : '') + (p ? '~' + p : '');
const parse = () => { const [m, p] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('~'); const [v = '', a = ''] = m.split('/'); return { v, a, p }; };
const go = h => { if (location.hash === h) route(); else location.hash = h; };

function start(fresh) {
  document.title = S.data.title;
  app.innerHTML = `<a class="skip" href="#main">Aller au contenu</a>
  <header class="top"><a class="brand" href="#/"><img src="icon.svg" alt="" width="28" height="28"><span>${esc(S.data.title)}</span></a>
    <nav class="main" aria-label="Rubriques">${NAV.slice(1).map(n => `<a href="#/${n[0]}" data-v="${n[0]}">${n[1]}</a>`).join('')}</nav>
    <button class="ib" id="find" aria-label="Rechercher une personne" title="Rechercher (touche /)">${icon('search')}</button><button class="ib who" id="who"></button></header>
  <main id="main" tabindex="-1"></main>
  <aside id="panel" aria-label="Fiche" hidden></aside>
  <nav class="tabs" aria-label="Rubriques">${NAV.slice(0, 4).map(n => `<a href="#/${n[0]}" data-v="${n[0]}">${icon(n[2])}${n[1]}</a>`).join('')}<a href="#/plus" data-v="plus">${icon('more')}Plus</a></nav>`;
  $('#find').onclick = find; $('#who').onclick = whoami; paintMe();
  if (!started) { started = true; addEventListener('hashchange', route); document.addEventListener('keydown', keys); document.addEventListener('click', clicks); }
  route(); bar();
  if (fresh && !LS.get('asked')) whoami(); else remind();
}
function clicks(ev) {
  if (!S.data) return;
  const b = ev.target.closest('[data-p]'); if (b) { ev.preventDefault(); open(b.dataset.p); return; }
  const h = ev.target.closest('[data-flash]'); if (h) { ptab = h.dataset.flash; flash(P.get(ptab)); return; }
  const f = ev.target.closest('[data-photo]'); if (f) { lightbox(f.dataset.photo, f.dataset.set?.split(',')); }
}
function keys(ev) {
  if (!S.data || $('dialog')) return;
  const typing = /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName);
  if ((ev.key === '/' && !typing) || (ev.key === 'k' && (ev.metaKey || ev.ctrlKey))) { ev.preventDefault(); find(); }
  else if (ev.key === 'Escape' && !$('#panel').hidden) closePanel();
  else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('g[data-p]')) { ev.preventDefault(); open(ev.target.dataset.p); }
}
const open = id => { document.querySelectorAll('dialog').forEach(d => d.close()); if (!cur.p) lastFocus = document.activeElement; go(url(cur.v, cur.a, id)); };
const closePanel = () => { go(url(cur.v, cur.a)); lastFocus?.isConnected && lastFocus.focus({ preventScroll: true }); };

function route() {
  const n = parse(), view = VIEWS[n.v] ? n.v : '';
  const same = cur.v === view && cur.a === n.a && $('#main').hasChildNodes();
  cur = { v: view, a: n.a, p: P.has(n.p) ? n.p : null };
  document.body.classList.toggle('open', !!cur.p);
  if (!same) {
    cleanup?.(); cleanup = null; const m = $('#main'); m.className = 'v-' + (view || 'home'); m.innerHTML = '';
    cleanup = VIEWS[view](m, n.a) ?? null; scrollTo(0, 0);
    $$('[data-v]').forEach(a => { const on = a.dataset.v === view || (a.dataset.v === 'plus' && a.closest('.tabs') && NAV.findIndex(x => x[0] === view) > 3); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    document.title = (view ? (NAV.find(x => x[0] === view)?.[1] ?? 'Rubriques') + ' · ' : '') + S.data.title;
  }
  panel(cur.p && P.get(cur.p));
}
function paintMe() { const w = $('#who'); w.innerHTML = S.me ? face(S.me) : icon('user'); w.setAttribute('aria-label', S.me ? `Vous êtes ${S.me.name}. Changer` : 'Indiquer qui vous êtes'); w.title = S.me ? S.me.name : 'Qui êtes-vous ?'; }
function whoami() {
  LS.set('asked', 1);
  const d = dialog(`<h2>Qui êtes-vous ?</h2><p>Le site indiquera votre lien de parenté avec chaque personne. Ce choix reste sur cet appareil.</p><div class="pk"></div>
    <div class="acts">${S.me ? '<button class="btn" data-no>Retirer mon identité</button>' : ''}<button class="btn" data-close>${S.me ? 'Garder ' + esc(S.me.first) : 'Je ne suis pas dans l’arbre'}</button></div><hr><button class="lnk" data-out>${icon('lock')}Verrouiller le site sur cet appareil</button>`, 'mid');
  const set = p => { S.me = p; LS.set('me', p?.id ?? null); d.close(); paintMe(); cur.v = null; route(); if (p) toast('Bonjour ' + p.first); };
  picker($('.pk', d), { label: 'Votre nom', placeholder: 'Tapez votre prénom', onPick: set }).input.focus();
  $('[data-no]', d)?.addEventListener('click', () => set(null));
  $('[data-out]', d).onclick = async () => { await forgetKey(); location.hash = ''; location.reload(); };
}
function find() {
  const d = dialog('<div class="pk"></div>', 'find');
  picker($('.pk', d), { label: 'Rechercher une personne', sub: p => S.me && toYou(p, S.me), onPick: p => open(p.id) }).input.focus();
}

/* ================= Fiche ================= */
const ELAB = { birth: p => 'Naissance', baptism: () => 'Baptême', death: () => 'Décès', burial: () => 'Inhumation', adoption: () => 'Adoption', marriage: () => 'Mariage', divorce: () => 'Divorce', emigration: () => 'Émigration', immigration: () => 'Immigration', naturalisation: () => 'Naturalisation' };
const where = ev => { const q = place(ev); return q ? `<a href="#/carte/${ev.p}">${esc(q.n)}</a>${ev.sub ? ' (' + esc(ev.sub) + ')' : ''}` + (q.dep || q.c ? `<span>${esc([q.dep, q.c !== 'France' && q.c].filter(Boolean).join(', '))}</span>` : '') : ''; };
let ptab = '';
const story = x => `<li><h4>${esc(questionOf(x.q).title)}</h4><p>${esc(x.a)}</p>${x.by ? `<small>Raconté par ${esc(x.by)}</small>` : ''}</li>`;
const tellMe = p => ready() ? `<button class="btn${p.qa?.length ? '' : ' pri'}" data-flash="${p.id}">${icon('play')}${p === S.me ? 'Raconter ma vie en 6 questions' : 'Répondre à 6 questions'}</button>` : '<p class="note">Le questionnaire s’ouvrira à la prochaine mise à jour de l’arbre.</p>';
function panel(p) {
  const el = $('#panel'); if (!p) { el.hidden = true; el.innerHTML = ''; document.body.classList.remove('open'); return; }
  const rel = S.me && toYou(p, S.me), A = age(p), ph = p.ph, hero = portrait(p);
  const evs = [...p.ev.map(x => ({ ...x, t2: ELAB[x.t]() })), ...families(p).flatMap(f => f.ev.map(x => ({ ...x, t2: ELAB[x.t]() + (x.t !== 'adoption' && partner(f, p) ? ' avec ' + partner(f, p).short : ''), fam: 1 })))]
    .filter(x => x.date || x.p != null || x.note || x.t === 'death').sort((a, b) => (a.date || b.date) ? cmpDate(a.date, b.date) : 0);
  const grp = (t, l, sub) => l.length ? `<section><h3>${t}</h3><div class="rows">${l.map(q => row(q, sub?.(q))).join('')}</div></section>` : '';
  const par = parents(p), nA = ancestors(p).size - 1, nD = descendants(p).size - 1;
  const godOf = all().filter(q => q.god.some(g => g.id === p.id));
  const st = { DIVORCED: 'divorcés', SEPARATED: 'séparés', COHABITATION: 'en couple', COMMON_LAW: 'en couple' };
  el.innerHTML = `<div class="ph"><button class="ib" data-x aria-label="Fermer la fiche">${icon('x')}</button></div>
  <div class="hd">${hero ? `<button class="hero ${p.sex === 'F' ? 'f' : ''}" data-photo="${hero}" data-set="${ph}" aria-label="Agrandir la photo"><img src="${thumb(hero)}" alt="${esc(p.name)}"></button>` : ''}
    <h2 tabindex="-1">${esc(p.g || 'Prénom inconnu')} <span>${esc(p.s || 'nom inconnu')}</span></h2>
    ${p.nick ? `<p>dit${fe(p)} « ${esc(p.nick)} »</p>` : ''}<p class="yr">${years(p)}</p>
    ${rel ? `<p class="rel">${cap(esc(rel))}</p>` : ''}</div>
  <div class="acts"><a class="btn pri" href="#/arbre/${p.id}">${icon('tree')}Voir dans l’arbre</a><button class="btn" data-share>${icon('share')}Partager</button>${S.me !== p ? `<a class="btn" href="#/parente/${S.me ? S.me.id : ''},${p.id}">${icon('link')}Parenté</a>` : ''}<button class="btn" data-fix>${icon('pen')}Compléter</button></div>
  <div class="ptabs" role="tablist"><button role="tab" id="t-fiche" aria-controls="p-fiche">Fiche</button><button role="tab" id="t-souv" aria-controls="p-souv">Souvenirs${p.qa?.length ? ` <small>${p.qa.length}</small>` : ''}</button></div>
  <div role="tabpanel" id="p-souv" aria-labelledby="t-souv">${byTheme(p.qa).map(([t, l]) => `<section><h3>${t}</h3><ul class="sto">${l.map(story).join('')}</ul></section>`).join('') || `<p class="note">Personne n’a encore raconté ${p === S.me ? 'votre histoire' : 'son histoire'}. Quelques mots suffisent pour commencer.</p>`}<div class="acts">${tellMe(p)}</div></div>
  <div role="tabpanel" id="p-fiche" aria-labelledby="t-fiche"><dl>${A ? `<dt>${p.dead ? 'Âge au décès' : 'Âge'}</dt><dd>${fage(A)}</dd>` : ''}${p.occ ? `<dt>Métier</dt><dd>${esc(cap(p.occ))}</dd>` : ''}${nA ? `<dt>Ancêtres connus</dt><dd>${nA}</dd>` : ''}${nD ? `<dt>Descendants</dt><dd>${nD}</dd>` : ''}</dl>
  ${evs.length ? `<section><h3>Repères</h3><ol class="ev">${evs.map(x => { const a = !['birth', 'death'].includes(x.t) && age(p, x.date); return `<li><b>${x.date?.y ?? ''}</b><div><strong>${esc(x.t2)}</strong>${x.date?.m ? `<span>${fdate(x.date)}${x.time ? ' à ' + x.time.replace(/:/, ' h ').replace(/ h 00$/, ' h') : ''}</span>` : x.date?.q ? `<span>${fdate(x.date)}</span>` : ''}${where(x)}${a && a.n > 0 ? `<span>à ${fage(a)}</span>` : ''}${x.note ? `<span>${esc(x.note)}</span>` : ''}</div></li>`; }).join('')}</ol></section>` : ''}
  ${p.note ? `<section><h3>Anecdote</h3><p class="note">${esc(p.note)}</p></section>` : ''}
  ${grp('Parents', par)}
  ${families(p).map(f => { const s = partner(f, p), k = kids(f); return s || k.length ? `<section><h3>${s ? (p.sex === s.sex ? 'Conjoint' : s.sex === 'F' ? 'Conjointe' : 'Conjoint') + (st[f.st] ? ` <small>${st[f.st]}</small>` : '') : 'Enfants'}</h3><div class="rows">${s ? row(s) : ''}</div>${k.length ? (s ? `<h4>${pl(k.length, 'enfant')}</h4>` : '') + `<div class="rows sub">${k.map(q => row(q)).join('')}</div>` : ''}</section>` : ''; }).join('')}
  ${grp('Frères et sœurs', siblings(p))}${grp('Demi-frères et demi-sœurs', halfSiblings(p))}
  ${grp('Parrain et marraine', p.god.map(g => P.get(g.id)).filter(Boolean), q => p.god.find(g => g.id === q.id).role)}${grp('Filleuls', godOf)}
  ${ph.length > 1 || (ph.length && !hero) ? `<section><h3>Photos</h3><div class="mini">${ph.map(i => `<button data-photo="${i}" data-set="${ph}" aria-label="Agrandir">${S.data.media[i].soft ? '<span>Photo sensible, toucher pour voir</span>' : `<img src="${thumb(i)}" alt="">`}</button>`).join('')}</div></section>` : ''}</div>`;
  if (ptab !== p.id) ptab = '';
  const tab = k => { for (const x of ['fiche', 'souv']) { $('#p-' + x, el).hidden = x !== k; $('#t-' + x, el).setAttribute('aria-selected', x === k); $('#t-' + x, el).tabIndex = x === k ? 0 : -1; } ptab = k === 'souv' ? p.id : ''; };
  tab(ptab ? 'souv' : 'fiche'); $('.ptabs', el).onclick = ev => { const b = ev.target.closest('[role=tab]'); if (b) tab(b.id.slice(2)); };
  $('.ptabs', el).onkeydown = ev => { if (/^Arrow(Left|Right)$/.test(ev.key)) { tab(ptab ? 'fiche' : 'souv'); $('[aria-selected=true]', el).focus(); } };
  el.hidden = false; el.scrollTop = 0; document.body.classList.add('open');
  $('[data-x]', el).onclick = closePanel; $('[data-fix]', el).onclick = () => ready() ? propose(p, () => fix(p)) : fix(p);
  $('[data-share]', el).onclick = () => share(p.name, `Fiche de ${p.name}`, location.href.split('#')[0] + url('arbre', p.id, p.id));
  $('h2', el).focus({ preventScroll: true });
}
async function share(title, text, link) {
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title, text, url: link }); } catch { } return; }
  await copy(link ?? text, 'Lien copié');
}
async function copy(t, m) { try { await navigator.clipboard.writeText(t); toast(m); } catch { dialog(`<h2>À copier</h2><textarea rows="5" readonly>${esc(t)}</textarea><div class="acts"><button class="btn" data-close>Fermer</button></div>`, 'mid'); } }
function fix(p) {
  const to = S.data.contact;
  const d = dialog(`<h2>Signaler une correction</h2><p>Une date, un lieu, une photo, une anecdote à ajouter sur ${esc(p.name)} ? ${to ? 'Votre logiciel de messagerie s’ouvrira avec le message.' : 'Le message sera copié : envoyez-le à la personne qui tient l’arbre.'}</p>
    <label for="fx">Votre message</label><textarea id="fx" rows="5"></textarea><div class="acts"><button class="btn pri" data-ok>${to ? 'Préparer l’e-mail' : 'Copier le message'}</button><button class="btn" data-close>Annuler</button></div>`, 'mid');
  $('#fx', d).focus();
  $('[data-ok]', d).onclick = () => {
    const t = `Arbre de famille : ${p.name} ${years(p) ? '(' + years(p) + ')' : ''}\n\n${$('#fx', d).value.trim()}${S.me ? '\n\n' + S.me.name : ''}`; d.close();
    if (to) location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent('Arbre : ' + p.name)}&body=${encodeURIComponent(t)}`; else copy(t, 'Message copié');
  };
}
function lightbox(id, set = [id]) {
  const own = new Map(all().flatMap(p => p.ph.map(i => [i, p]))); let i = Math.max(0, set.indexOf(id));
  const d = dialog(`<button class="ib" data-close aria-label="Fermer">${icon('x')}</button><figure><img alt=""><figcaption></figcaption></figure>${set.length > 1 ? `<button class="ib nav l" aria-label="Photo précédente">${icon('left')}</button><button class="ib nav r" aria-label="Photo suivante">${icon('right')}</button>` : ''}`, 'box');
  const show = async n => {
    i = (n + set.length) % set.length; const k = set[i], m = S.data.media[k], p = own.get(k), im = $('img', d);
    im.src = thumb(k); im.alt = p.name;
    $('figcaption', d).innerHTML = `<button data-p="${p.id}"><b>${esc(p.name)}</b></button><span>${esc([years(p), S.me && toYou(p, S.me)].filter(Boolean).join(' · '))}</span>${m.note || m.date ? `<span>${esc([m.note, fdate(m.date)].filter(Boolean).join(', '))}</span>` : ''}${set.length > 1 ? `<small>${i + 1} / ${set.length}</small>` : ''}`;
    try { const u = await photo(k); if (set[i] === k) im.src = u; } catch { toast('La photo en grand n’a pas pu être chargée.'); }
  };
  $('.l', d)?.addEventListener('click', () => show(i - 1)); $('.r', d)?.addEventListener('click', () => show(i + 1));
  d.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft') show(i - 1); if (ev.key === 'ArrowRight') show(i + 1); });
  let sx; d.addEventListener('touchstart', ev => sx = ev.touches[0].clientX, { passive: true }); d.addEventListener('touchend', ev => { const dx = ev.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50 && set.length > 1) show(i + (dx < 0 ? 1 : -1)); });
  show(i);
}

/* ================= Dates ================= */
function occasions() {
  const now = new Date(); now.setHours(0, 0, 0, 0); const out = [];
  const add = (type, d, who, n) => { let y = now.getFullYear(); const at = Y => new Date(Y, d.m - 1, d.d); if (at(y) < now) y++; if (d.m === 2 && d.d === 29 && at(y).getMonth() !== 1) out.push({ type, who, n: y - d.y, when: new Date(y, 1, 28), d }); else out.push({ type, who, n: y - d.y, when: at(y), d }); };
  for (const p of P.values()) {
    const b = p.birth?.date, x = p.death?.date;
    if (b?.d && !b.q) { if (p.alive) add('birth', b, [p]); }
    if (x?.d && !x.q) add('death', x, [p]);
  }
  for (const f of F.values()) { const d = wed(f)?.date, w = [P.get(f.h), P.get(f.w)]; if (d?.d && !d.q && w.every(p => p?.alive) && !['DIVORCED', 'SEPARATED'].includes(f.st)) add('marriage', d, w); }
  return out.sort((a, b) => a.when - b.when);
}
const inDays = d => { const n = new Date(); n.setHours(0, 0, 0, 0); const k = Math.round((d - n) / 864e5); return k === 0 ? 'aujourd’hui' : k === 1 ? 'demain' : k < 31 ? `dans ${k} jours` : ''; };
const occ = o => `<li class="oc ${o.type}"><b>${o.when.getDate()}</b><div class="fc">${o.who.map(p => `<button data-p="${p.id}" aria-label="${esc(p.name)}">${face(p)}</button>`).join('')}</div><div><strong>${o.who.map(p => esc(o.who.length > 1 ? p.first : p.short)).join(' et ')}</strong><span>${o.type === 'birth' ? (o.n ? `${o.n} ans` : 'Naissance') : o.type === 'marriage' ? `${pl(o.n, 'an')} de mariage` : `Décédé${fe(o.who[0])} en ${o.d.y}`}${inDays(o.when) ? ' · ' + inDays(o.when) : ''}</span></div></li>`;
function byMonth(l) { const g = []; for (const o of l) { const k = month(o.when.getMonth() + 1) + ' ' + o.when.getFullYear(); if (g.at(-1)?.[0] !== k) g.push([k, []]); g.at(-1)[1].push(o); } return g; }
function ics() {
  const z = n => String(n).padStart(2, '0'), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Arbre de famille//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Anniversaires de la famille'], ic = s => s.replace(/([,;\\])/g, '\\$1');
  for (const o of occasions().filter(o => o.type !== 'death')) {
    const nx = new Date(o.when); nx.setDate(nx.getDate() + 1); const f = d => `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}`;
    L.push('BEGIN:VEVENT', `UID:${o.type}-${o.who.map(p => p.id).join('-')}@arbre`, `DTSTAMP:${f(new Date())}T000000Z`, `DTSTART;VALUE=DATE:${f(o.when)}`, `DTEND;VALUE=DATE:${f(nx)}`, 'RRULE:FREQ=YEARLY', `SUMMARY:${ic(o.type === 'birth' ? `Anniversaire ${deName(o.who[0].short)} (${o.d.y})` : `Mariage de ${o.who.map(p => p.first).join(' et ')} (${o.d.y})`)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  L.push('END:VCALENDAR'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar' })); a.download = 'anniversaires-famille.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
  toast('Ouvrez le fichier pour l’ajouter à votre agenda');
}

/* ================= Vues ================= */
const shuffle = (l, seed) => { const a = [...l]; let s = seed ?? Math.random() * 1e9 | 0; for (let i = a.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const seg = (name, opts, val, label) => `<fieldset class="seg"><legend class="sr">${label}</legend>${opts.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${v === val ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
let treeState = { mode: 'arbre', up: 3, down: 2, gens: 5 };

const VIEWS = {
  ''(m) {
    const me = S.me, day = new Date(), ph = shuffle(all().filter(portrait), day.getFullYear() * 400 + day.getMonth() * 31 + day.getDate());
    const ys = all().map(p => p.by).filter(Boolean), min = Math.min(...ys);
    const next = occasions().filter(o => o.type !== 'death').slice(0, 5);
    const near = me ? [...parents(me), ...spouses(me), ...children(me), ...siblings(me), ...parents(me).flatMap(parents), ...parents(me).flatMap(siblings)] : [];
    const tiles = ph.slice(0, 42).map(p => `<button class="t" data-p="${p.id}" title="${esc(p.name)}" aria-label="${esc(p.name)}">${face(p)}</button>`);
    const num = (n, t, h) => `<a class="t num" href="${h}"><b>${n}</b><span>${t}</span></a>`;
    tiles.splice(9, 0, num(P.size, 'personnes', '#/famille')); tiles.splice(22, 0, num(min, 'première naissance', '#/chiffres')); tiles.splice(38, 0, num(S.data.places.length, 'lieux', '#/carte'));
    m.innerHTML = `<div class="intro"><h1>${me ? `Bonjour ${esc(me.first)}` : esc(S.data.title)}</h1><div class="pk"></div>
      <div class="acts"><a class="btn pri" href="#/arbre/${me ? me.id : ''}">${icon('tree')}${me ? 'Voir mon arbre' : 'Explorer l’arbre'}</a>${me ? '' : '<button class="btn" data-me>Dire qui je suis</button>'}</div></div>
      <div class="mosaic">${tiles.join('')}</div>
      <div class="cols"><section><h2>Prochaines dates</h2><ul class="ocs">${next.map(o => occ(o).replace('</b>', `<i>${month(o.when.getMonth() + 1).slice(0, 4).replace(/^(mars|mai|juin|août)?.*$/, (s, a) => a || month(o.when.getMonth() + 1).slice(0, 3) + '.')}</i></b>`)).join('')}</ul><a class="more" href="#/dates">Toutes les dates</a></section>
      ${near.length ? `<section><h2>Votre famille proche</h2><div class="near">${near.slice(0, 12).map(p => `<button data-p="${p.id}">${face(p)}<b>${esc(p.first)}</b><small>${esc(toYou(p, me).replace('votre ', ''))}</small></button>`).join('')}</div></section>` : ''}
      <section class="exp"><h2>Explorer</h2>${NAV.slice(1).map(n => `<a href="#/${n[0]}">${icon(n[2])}<b>${n[1]}</b><span>${DESC[n[0]]}</span></a>`).join('')}</section></div>`;
    picker($('.pk', m), { label: 'Rechercher une personne', hideLabel: true, sub: p => me && toYou(p, me), onPick: p => open(p.id) });
    $('[data-me]', m)?.addEventListener('click', whoami);
  },

  plus(m) { m.innerHTML = `<h1>Rubriques</h1><section class="exp">${NAV.slice(4).map(n => `<a href="#/${n[0]}">${icon(n[2])}<b>${n[1]}</b><span>${DESC[n[0]]}</span></a>`).join('')}</section>`; },

  arbre(m, id) {
    const f = P.get(id) ?? S.me ?? P.get(S.data.root), T = treeState, open_ = { up: new Map(), down: new Map() };
    const path = S.me && S.me !== f ? relation(f, S.me)?.path : null, rel = S.me && S.me !== f && toYou(f, S.me);
    m.innerHTML = `<div class="bar"><div class="cf">${face(f)}<div><h1>${esc(f.short)}</h1>${rel ? `<p class="rel">${cap(esc(rel))}</p>` : ''}</div></div>
      ${seg('mode', [['arbre', 'Arbre'], ['eventail', 'Éventail'], ['liste', 'Liste']], T.mode, 'Type de vue')}<div class="pk"></div>${S.me && S.me !== f ? `<a class="btn" href="#/arbre/${S.me.id}">${icon('target')}Moi</a>` : ''}<button class="btn" data-exp aria-label="Exporter ou imprimer">${icon('dl')}<span>Exporter</span></button></div><div class="stage"></div>`;
    picker($('.pk', m), { label: 'Centrer sur', hideLabel: true, placeholder: 'Centrer sur…', onPick: p => go('#/arbre/' + p.id) });
    $('[data-exp]', m).onclick = () => openPoster(f, { modele: T.mode, up: T.mode === 'eventail' ? T.gens : T.up, down: T.down, full: photo });
    const st = $('.stage', m); let pz, box;
    const step2 = (k, t, a, b) => `<div class="stp"><span>${t}</span><button data-s="${k}" data-d="-1" aria-label="Moins : ${t}" ${T[k] <= a ? 'disabled' : ''}>${icon('minus')}</button><b>${T[k]}</b><button data-s="${k}" data-d="1" aria-label="Plus : ${t}" ${T[k] >= b ? 'disabled' : ''}>${icon('plus')}</button></div>`;
    function paint(keep) {
      pz?.destroy(); pz = null; st.className = 'stage ' + T.mode;
      if (T.mode === 'liste') return list();
      const old = keep && box ? { ...keep } : null;
      st.innerHTML = `<div class="layer"></div><div class="gen">${T.mode === 'arbre' ? step2('up', 'Ascendants', 0, 10) + step2('down', 'Descendants', 0, 6) : step2('gens', 'Générations', 2, 7)}</div>
        <div class="zm"><button data-z="1.3" aria-label="Zoomer">${icon('plus')}</button><button data-z=".77" aria-label="Dézoomer">${icon('minus')}</button><button data-z="fit" aria-label="Tout afficher" title="Tout afficher">${icon('fit')}</button></div>
        ${path && T.mode === 'arbre' ? '<p class="key"><i></i>Le fil bleu mène à vous</p>' : ''}`;
      const layer = $('.layer', st); pz = new PanZoom(st, layer);
      if (T.mode === 'arbre') { const L = layout(f, { up: T.up, down: T.down, open: open_ }); layer.innerHTML = draw(L, f, path, S.me); box = L.box; }
      else { const V = fan(f, T.gens, new Set(path)); layer.innerHTML = V.svg; box = V.box; }
      if (old) { pz.x = old.x; pz.y = old.y; pz.k = old.k; pz.apply(); }
      else if (T.mode === 'arbre') { const k = pz.fit(box, 1, .1), mn = innerWidth < 700 ? .62 : .6; if (k < mn) pz.center(0, 0, mn); }
      else pz.fit(box, 1.4);
    }
    function list() {
      const li = (p, d) => { const k = children(p); const sp = spouses(p).map(s => `<button class="sp" data-p="${s.id}">${esc(s.short)}</button>`).join(', '); const hd = `<button class="nm" data-p="${p.id}">${face(p)}<b>${esc(p.short)}</b><small>${years(p)}</small></button>${sp ? `<span class="wi">avec ${sp}</span>` : ''}`; return `<li>${k.length ? `<details${d < 2 ? ' open' : ''}><summary aria-label="Enfants ${esc(deName(p.first || 'cette personne'))}">${icon('right')}<small>${k.length}</small></summary><ul>${k.map(c => li(c, d + 1)).join('')}</ul></details>` : ''}<div class="ln">${hd}</div></li>`; };
      const an = ancestors(f), G = []; for (const [p, d] of an) if (d) (G[d] ??= []).push(p);
      st.innerHTML = `<div class="two"><section><h2>Descendants</h2>${children(f).length ? `<ul class="ds">${li(f, 0)}</ul>` : `<p>Aucun descendant connu.</p>`}</section><section><h2>Ancêtres</h2>${G.length ? G.map((l, d) => `<details${d < 4 ? ' open' : ''} class="gn"><summary>${d === 1 ? 'Parents' : d === 2 ? 'Grands-parents' : d < 5 ? cap('arrière-'.repeat(d - 2)) + 'grands-parents' : d + 'e génération'}<small>${l.length} sur ${2 ** d}</small></summary><div class="rows">${l.map(p => row(p, [years(p), p.occ].filter(Boolean).join(' · '))).join('')}</div></details>`).join('') : '<p>Aucun ancêtre connu.</p>'}</section></div>`;
    }
    $$('[name=mode]', m).forEach(r => r.onchange = () => { T.mode = r.value; box = null; paint(); });
    st.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.s) { T[b.dataset.s] += +b.dataset.d; open_.up.clear(); open_.down.clear(); paint(); }
      else if (b.dataset.z === 'fit') { pz.ease(); pz.fit(box, 1.4, .1); } else if (b.dataset.z) pz.zoom(+b.dataset.z);
      else if (b.dataset.up || b.dataset.down) { const k = b.dataset.up ? 'up' : 'down', i = b.dataset[k]; open_[k].get(i) ? open_[k].delete(i) : open_[k].set(i, true); paint({ x: pz.x, y: pz.y, k: pz.k }); }
    });
    st.addEventListener('dblclick', ev => { const b = ev.target.closest('[data-p]'); if (b && T.mode !== 'liste') go('#/arbre/' + b.dataset.p); });
    paint(); return () => pz?.destroy();
  },

  famille(m) {
    const q = JSON.parse(sessionStorage.getItem('arbre.q') || '{"t":"","n":"","f":"tous","o":"nom"}');
    const names = Object.entries(all().reduce((o, p) => { if (p.s) o[p.s] = (o[p.s] ?? 0) + 1; return o; }, {})).sort((a, b) => a[0].localeCompare(b[0], 'fr'));
    m.innerHTML = `<h1>Personnes</h1><div class="flt"><div class="field">${icon('search')}<input id="ft" type="search" aria-label="Filtrer" placeholder="Prénom, nom, métier, village…" value="${esc(q.t)}"></div>
      <select id="fn" aria-label="Nom de famille"><option value="">Tous les noms</option>${names.map(([n, c]) => `<option value="${esc(n)}"${n === q.n ? ' selected' : ''}>${esc(n)} (${c})</option>`).join('')}</select>
      <select id="fo" aria-label="Trier">${[['nom', 'Trier par nom'], ['prenom', 'Trier par prénom'], ['jeune', 'Du plus jeune au plus ancien'], ['ancien', 'Du plus ancien au plus jeune']].map(o => `<option value="${o[0]}"${o[0] === q.o ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>
      ${seg('ff', [['tous', 'Tous'], ['vivants', 'Vivants'], ['ancetres', S.me ? 'Mes ancêtres' : 'Ancêtres'], ['photo', 'Avec photo']], q.f, 'Filtrer par')}</div><p class="cnt" aria-live="polite"></p><div class="dir"></div>`;
    const anc = ancestors(S.me ?? P.get(S.data.root));
    const run = () => {
      Object.assign(q, { t: $('#ft').value, n: $('#fn').value, o: $('#fo').value, f: $('[name=ff]:checked').value }); sessionStorage.setItem('arbre.q', JSON.stringify(q));
      let l = q.t.trim() ? search(q.t) : all();
      l = l.filter(p => (!q.n || p.s === q.n) && (q.f === 'tous' || (q.f === 'vivants' && p.alive) || (q.f === 'photo' && portrait(p)) || (q.f === 'ancetres' && anc.get(p) > 0)));
      const y = (a, b) => (a.by ?? a.dy ?? -1) - (b.by ?? b.dy ?? -1);
      l.sort({ nom: byName, prenom: (a, b) => (a.g || 'zzz').localeCompare(b.g || 'zzz', 'fr'), jeune: (a, b) => y(b, a), ancien: (a, b) => (a.by ?? a.dy ?? 9999) - (b.by ?? b.dy ?? 9999) }[q.o]);
      $('.cnt', m).textContent = pl(l.length, 'personne');
      const key = p => q.o === 'nom' ? (p.s ? norm(p.s)[0].toUpperCase() : '?') : q.o === 'prenom' ? (p.g ? norm(p.g)[0].toUpperCase() : '?') : (p.by ?? p.dy) ? Math.floor((p.by ?? p.dy) / 100) * 100 : 'Sans date';
      const G = []; for (const p of l) { const k = key(p); if (G.at(-1)?.[0] !== k) G.push([k, []]); G.at(-1)[1].push(p); }
      $('.dir', m).innerHTML = G.map(([k, ps]) => `<section><h2>${k}</h2><div class="rows">${ps.map(p => row(p, [years(p), S.me ? toYou(p, S.me) : p.occ].filter(Boolean).join(' · '))).join('')}</div></section>`).join('') || '<p class="none">Personne ne correspond à ces filtres. Retirez-en un pour élargir la recherche.</p>';
    };
    $('.flt', m).addEventListener('input', run); run();
  },

  photos(m) {
    const L = all().flatMap(p => p.ph.filter(i => !S.data.media[i].soft).map(i => ({ i, p, y: S.data.media[i].date?.y })));
    m.innerHTML = `<h1>Photos</h1><div class="flt">${seg('fp', [['tous', 'Toutes'], ['vivants', 'Vivants'], ['anciens', 'Disparus']], 'tous', 'Filtrer')}<button class="btn" data-dia>${icon('show')}Diaporama</button></div><p class="cnt"></p><div class="gal"></div>`;
    let set = [];
    const run = () => { const v = $('[name=fp]:checked', m).value; const l = L.filter(x => v === 'tous' || (v === 'vivants') === !x.p.dead).sort((a, b) => (b.p.est ?? 0) - (a.p.est ?? 0)); set = l.map(x => x.i); $('.cnt', m).textContent = pl(l.length, 'photo') + ', des plus jeunes aux plus anciens'; $('.gal', m).innerHTML = l.map(x => `<button data-k="${x.i}"><img loading="lazy" src="${thumb(x.i)}" alt=""><b>${esc(x.p.first || 'Prénom inconnu')}</b><small>${esc(x.p.s)}</small></button>`).join(''); };
    $('.flt', m).addEventListener('change', run); run();
    $('.gal', m).onclick = ev => { const b = ev.target.closest('[data-k]'); if (b) lightbox(b.dataset.k, set); };
    $('[data-dia]', m).onclick = () => { lightbox(set[0], shuffle(set)); const d = $('dialog.box'), t = setInterval(() => $('.r', d)?.click(), 4000); d.addEventListener('close', () => clearInterval(t)); };
  },

  souvenirs(m) {
    const told = () => all().filter(p => p.qa?.length).sort((a, b) => (a.est ?? 9999) - (b.est ?? 9999)), L = told(), n = L.reduce((s, p) => s + p.qa.length, 0);
    const near = S.me ? [S.me, ...parents(S.me), ...parents(S.me).flatMap(parents), ...spouses(S.me), ...siblings(S.me), ...children(S.me)].filter((p, i, l) => l.indexOf(p) === i && !p.qa?.length).slice(0, 6) : [];
    m.innerHTML = `<h1>Souvenirs</h1><div class="noprint"><p class="lead">Une manie, une recette, un fou rire : chaque réponse enrichit le livre de la famille.</p>
      <div class="telltop"><div class="pk"></div>${near.length ? `<div class="near">${near.map(p => `<button data-tell="${p.id}">${face(p)}<b>${esc(p === S.me ? 'Vous' : p.first || 'Inconnu')}</b></button>`).join('')}</div>` : ''}</div>
      ${n ? `<div class="flt"><div class="field">${icon('search')}<input type="search" id="sq" aria-label="Chercher dans les souvenirs" placeholder="Chercher dans les souvenirs"></div><select id="st" aria-label="Thème"><option value="">Tous les thèmes</option>${THEMES.map(t => `<option>${t}</option>`).join('')}</select><button class="btn" id="sp">${icon('print')}Imprimer le livre</button></div><p class="cnt" aria-live="polite"></p>` : ''}</div><div class="bookp"></div>`;
    const tell = p => { ptab = p.id; open(p.id); if (ready()) flash(p); };
    picker($('.pk', m), { label: 'Sur qui voulez-vous raconter un souvenir ?', placeholder: 'Tapez son prénom', onPick: tell });
    m.onclick = ev => { const b = ev.target.closest('[data-tell]'); if (b) tell(P.get(b.dataset.tell)); };
    const box = $('.bookp', m); if (!n) { box.innerHTML = '<p>Aucun souvenir pour le moment. Choisissez une personne pour écrire le premier.</p>'; return () => { m.onclick = null; }; }
    const paint = () => {
      const t = norm($('#sq', m).value.trim()), th = $('#st', m).value; let c = 0;
      const out = L.map(p => { const l = p.qa.filter(x => (!th || questionOf(x.q).theme === th) && (!t || norm([x.a, questionOf(x.q).title, x.by, p.name].join(' ')).includes(t))); c += l.length; return l.length ? `<article><header>${row(p, [years(p), S.me && toYou(p, S.me)].filter(Boolean).join(' · '))}</header><ul class="sto">${byTheme(l).flatMap(x => x[1]).map(story).join('')}</ul></article>` : ''; }).join('');
      box.innerHTML = out || '<p>Aucun souvenir ne correspond à cette recherche.</p>'; $('.cnt', m).textContent = pl(c, 'souvenir');
    };
    $('#sq', m).oninput = paint; $('#st', m).onchange = paint; $('#sp', m).onclick = () => print(); paint(); return () => { m.onclick = null; };
  },

  dates(m) {
    const O = occasions();
    m.innerHTML = `<h1>Dates</h1><div class="flt">${seg('fd', [['birth', 'Anniversaires'], ['marriage', 'Mariages'], ['death', 'En mémoire']], 'birth', 'Type de date')}<button class="btn" data-ics>${icon('dl')}Ajouter à mon agenda</button></div><div class="cal"></div>`;
    const run = () => { const l = O.filter(o => o.type === $('[name=fd]:checked', m).value); $('.cal', m).innerHTML = byMonth(l).map(([k, os]) => `<section><h2>${cap(k)}</h2><ul class="ocs">${os.map(occ).join('')}</ul></section>`).join('') || '<p class="none">Aucune date connue.</p>'; };
    $('.flt', m).addEventListener('change', run); run(); $('[data-ics]', m).onclick = ics;
  },

  carte(m, a) {
    const PER = [['tous', 'Toutes les époques', 0, 3000], ['xviii', 'Avant 1800', 0, 1799], ['xix', 'XIXe siècle', 1800, 1899], ['xx', 'XXe siècle', 1900, 1999], ['xxi', 'XXIe siècle', 2000, 3000]];
    m.innerHTML = `<div class="side"><h1>Carte</h1><select aria-label="Époque">${PER.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('')}</select><div class="pls"></div></div><div class="mapw"><div class="map"></div><div class="zm"><button data-z="1" aria-label="Zoomer">${icon('plus')}</button><button data-z="-1" aria-label="Dézoomer">${icon('minus')}</button><button data-z="fit" aria-label="Tout afficher">${icon('fit')}</button></div></div>`;
    const at = S.data.places.map(() => []);
    for (const p of P.values()) for (const x of p.ev) if (x.p != null) at[x.p].push({ y: x.date?.y ?? p.est, t: ELAB[x.t](), who: [p] });
    for (const f of F.values()) for (const x of f.ev) if (x.p != null) { const w = [P.get(f.h), P.get(f.w)].filter(Boolean); at[x.p].push({ y: x.date?.y ?? w[0]?.est, t: ELAB[x.t](), who: w }); }
    let L = [], sel = null; const box = $('.pls', m), map = new SlippyMap($('.map', m), pick);
    function run() { const [, , lo, hi] = PER.find(p => p[0] === $('select', m).value); L = S.data.places.map((q, i) => ({ q, i, ev: at[i].filter(x => lo === 0 && hi === 3000 || (x.y >= lo && x.y <= hi)) })).filter(x => x.ev.length).sort((x, y) => y.ev.length - x.ev.length); map.set(L.filter(x => x.q.lat != null).map(x => ({ i: x.i, lat: x.q.lat, lon: x.q.lon, n: x.ev.length, r: 7 + Math.sqrt(x.ev.length) * 2.6, t: esc(`${x.q.n}, ${pl(x.ev.length, 'événement')}`) }))); sel = null; list(); }
    function list() { box.innerHTML = `<p class="cnt">${pl(L.length, 'lieu', 'lieux')}</p>` + L.map(x => `<button class="plc" data-i="${x.i}"><b>${esc(x.q.n)}</b><small>${esc([x.q.dep, x.q.c].filter(Boolean).join(', ') || 'non situé sur la carte')}</small><i>${x.ev.length}</i></button>`).join(''); }
    function pick(i) { const x = L.find(l => l.i === i); if (!x) return; sel = i; map.active(i); if (x.q.lat != null) map.go(x.q.lat, x.q.lon, Math.max(map.z, 11)); box.innerHTML = `<button class="lnk" data-back>${icon('left')}Tous les lieux</button><h2>${esc(x.q.n)}</h2><p>${esc([x.q.dep, x.q.reg, x.q.c].filter(Boolean).join(', '))}</p><div class="rows">${x.ev.sort((a, b) => (a.y ?? 0) - (b.y ?? 0)).map(v => v.who.map(p => row(p, [v.t, v.y].filter(Boolean).join(' · '))).join('')).join('')}</div>`; $('.side', m).scrollTop = 0; }
    const fit = () => { const c = L.filter(x => x.q.lat != null), md = k => c.map(x => x.q[k]).sort((a, b) => a - b)[c.length >> 1]; const a0 = md('lat'), o0 = md('lon'); const near = c.filter(x => Math.abs(x.q.lat - a0) < 1 && Math.abs(x.q.lon - o0) < 1); map.fit((near.length ? near : c).map(x => [x.q.lat, x.q.lon])); };
    box.onclick = ev => { const b = ev.target.closest('button'); if (b?.dataset.i) pick(+b.dataset.i); else if (b && 'back' in b.dataset) { sel = null; map.active(-1); list(); } };
    $('.zm', m).onclick = ev => { const z = ev.target.closest('button')?.dataset.z; if (z === 'fit') map.fit(L.filter(x => x.q.lat != null).map(x => [x.q.lat, x.q.lon])); else if (z) map.zoom(+z); };
    $('select', m).onchange = () => { run(); fit(); };
    run(); fit(); if (a && S.data.places[a]) pick(+a);
    return () => map.destroy();
  },

  parente(m, a) {
    let [x, y] = (a || '').split(',').map(i => P.get(i)); x ??= S.me ?? undefined;
    m.innerHTML = `<h1>Parenté</h1><div class="duo"><div class="pa"></div><button class="ib" data-sw aria-label="Inverser" title="Inverser">${icon('swap')}</button><div class="pb"></div></div><div class="res"></div>`;
    const upd = () => { history.replaceState(null, '', url('parente', (x?.id ?? '') + ',' + (y?.id ?? ''))); cur.a = parse().a; show(); };
    const A = picker($('.pa', m), { label: 'Première personne', value: x, onPick: p => { x = p; upd(); } }), B = picker($('.pb', m), { label: 'Deuxième personne', value: y, onPick: p => { y = p; upd(); } });
    $('[data-sw]', m).onclick = () => { [x, y] = [y, x]; A.set(x); B.set(y); upd(); };
    function show() {
      const r = $('.res', m); if (!x || !y) { r.innerHTML = '<p class="none">Choisissez deux personnes pour connaître leur lien de parenté.</p>'; return; }
      const R = relation(y, x); if (!R) { r.innerHTML = `<p class="big">Aucun lien connu entre ${esc(x.short)} et ${esc(y.short)}.</p>`; return; }
      if (R.self) { r.innerHTML = '<p class="big">C’est la même personne.</p>'; return; }
      const s = (p, q) => S.me === q ? toYou(p, q) : toOther(p, q), v = R.path;
      r.innerHTML = `<p class="big">${S.me === y ? 'Vous êtes' : esc(y.first || y.name) + ' est'} <mark>${esc(s(y, x))}</mark>.</p><p class="inv">Et ${S.me === x ? 'vous êtes' : esc(x.first || x.name) + ' est'} ${esc(s(x, y))}.</p>
        ${R.common?.length && R.dx && R.dy ? `<p>${R.common.length > 1 ? 'Ancêtres communs' : 'Ancêtre commun'} : ${R.common.map(p => `<button class="lk" data-p="${p.id}">${esc(p.name)}</button>`).join(' et ')}</p>` : ''}
        <ol class="chain">${v.map((p, i) => `<li>${i ? `<span>${esc(step(v[i - 1], p))}</span>` : ''}<button data-p="${p.id}">${face(p)}<b>${esc(p.first || '?')}</b><small>${esc(p.s || '?')}</small></button></li>`).join('')}</ol>`;
    }
    show(); if (!x) A.input.focus(); else if (!y) B.input.focus();
  },

  jeu(m) {
    const pool = all().filter(p => portrait(p) && known(p)), N = 10; let deck, n, ok;
    const best = () => +(LS.get('best') ?? 0);
    const intro = () => { m.innerHTML = `<div class="game"><h1>Qui est-ce ?</h1><p>Dix portraits, quatre prénoms à chaque fois. ${best() ? `Votre record : ${best()} sur ${N}.` : ''}</p><button class="btn pri">Commencer</button></div>`; $('.btn', m).onclick = () => { deck = shuffle(pool).slice(0, N); n = ok = 0; ask(); }; };
    const ask = () => {
      const p = deck[n], alt = shuffle(pool.filter(q => q !== p && q.sex === p.sex && q.first !== p.first).sort((a, b) => Math.abs(a.est - p.est) - Math.abs(b.est - p.est)).slice(0, 9)).filter((q, i, l) => l.findIndex(z => z.first === q.first) === i).slice(0, 3);
      m.innerHTML = `<div class="game on"><p class="cnt">${n + 1} / ${N} · ${pl(ok, 'bonne réponse', 'bonnes réponses')}</p><div class="pic ${p.sex === 'F' ? 'f' : ''}"><img src="${thumb(portrait(p))}" alt="Portrait à reconnaître"></div><h1>Qui est-ce ?</h1><div class="ans">${shuffle([p, ...alt]).map(q => `<button class="btn" data-q="${q.id}">${esc(q.short)}</button>`).join('')}</div><div class="fb" aria-live="polite"></div></div>`;
      photo(portrait(p)).then(u => { const i = $('.pic img', m); if (i && deck[n] === p) i.src = u; }).catch(() => { });
      $('.ans', m).onclick = ev => { const b = ev.target.closest('button'); if (!b || b.disabled) return; const good = b.dataset.q === p.id; ok += good; $$('.ans button', m).forEach(q => { q.disabled = true; if (q.dataset.q === p.id) q.classList.add('good'); }); if (!good) b.classList.add('bad');
        const r = S.me && toYou(p, S.me); $('.fb', m).innerHTML = `<p><b>${good ? 'Oui' : 'Non'}</b>, c’est ${esc(p.name)}${r ? ', ' + esc(r) : ''}.</p><button class="btn pri">${n + 1 < N ? 'Suivant' : 'Voir le résultat'}</button>`; $('.fb .btn', m).onclick = () => ++n < N ? ask() : end(); $('.fb .btn', m).focus(); };
    };
    const end = () => { const rec = ok > best(); if (rec) LS.set('best', ok); m.innerHTML = `<div class="game"><p class="score">${ok}<span>/ ${N}</span></p><p>${rec ? 'Nouveau record sur cet appareil.' : `Votre record : ${best()} sur ${N}.`}</p><button class="btn pri">Rejouer</button></div>`; $('.btn', m).onclick = () => { deck = shuffle(pool).slice(0, N); n = ok = 0; ask(); }; };
    intro();
  },

  chiffres(m) {
    const L = all(), cnt = (l, k) => Object.entries(l.reduce((o, p) => { const v = k(p); if (v) o[v] = (o[v] ?? 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]);
    const life = L.map(p => ({ p, a: p.dead && p.dy ? age(p) : null })).filter(x => x.a).sort((a, b) => b.a.n - a.a.n);
    const old = L.filter(p => p.alive && age(p)).sort((a, b) => a.by - b.by || cmpDate(a.birth.date, b.birth.date)).slice(0, 5);
    const fams = [...F.values()].filter(f => f.ch.length > 1).sort((a, b) => b.ch.length - a.ch.length).slice(0, 5);
    const long = [...F.values()].map(f => { const w = wed(f)?.date?.y, a = P.get(f.h), b = P.get(f.w); if (!w || !a || !b || ['DIVORCED', 'SEPARATED'].includes(f.st)) return; const nowY = new Date().getFullYear(); if (![a, b].every(p => p.dy || p.alive)) return; return { f, a, b, n: Math.min(a.dy ?? nowY, b.dy ?? nowY) - w }; }).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 5);
    const step = 25, B = new Map(); L.forEach(p => { if (p.by) { const k = Math.floor(p.by / step) * step; B.set(k, (B.get(k) ?? 0) + 1); } });
    const lo = Math.min(...B.keys()), hi = Math.max(...B.keys()), bars = []; for (let k = lo; k <= hi; k += step) bars.push([k, B.get(k) ?? 0]); const mx = Math.max(...bars.map(b => b[1]));
    const avg = (a, b) => { const l = life.filter(x => x.p.by >= a && x.p.by < b); return l.length > 4 ? [Math.round(l.reduce((s, x) => s + x.a.n, 0) / l.length), l.length] : null; };
    const hb = (l, max = l[0]?.[1]) => `<ol class="hb">${l.map(([k, v]) => `<li><span>${esc(k)}</span><i style="width:${v / max * 100}%"></i><b>${v}</b></li>`).join('')}</ol>`;
    const jobs = cnt(L.filter(p => p.occ), p => ({ cultivateur: 'Cultivateur, agriculteur', agriculteur: 'Cultivateur, agriculteur', agricultrice: 'Cultivateur, agriculteur', infirmière: 'Infirmier, infirmière', infirmier: 'Infirmier, infirmière' }[p.occ.toLowerCase().split(' ')[0]] ?? cap(p.occ.toLowerCase())));
    m.innerHTML = `<h1>Chiffres</h1><div class="kpi">${[[L.length, 'personnes'], [Math.max(...ancestors(P.get(S.data.root)).values()) + 1, 'générations'], [cnt(L, p => p.s).length, 'noms de famille'], [S.data.places.length, 'lieux']].map(k => `<div><b>${k[0]}</b><span>${k[1]}</span></div>`).join('')}</div>
      <section><h2>Naissances connues, par quart de siècle</h2><div class="hist" role="img" aria-label="${bars.map(b => `${b[0]} à ${b[0] + step - 1} : ${b[1]}`).join(', ')}">${bars.map(([k, v]) => `<div tabindex="0" data-tip="${k}–${k + step - 1} : ${pl(v, 'naissance')}"><i style="height:${v / mx * 100}%">${v === mx ? `<b>${v}</b>` : ''}</i>${k % 50 === 0 ? `<span>${k}</span>` : ''}</div>`).join('')}</div></section>
      <div class="cols"><section><h2>Prénoms les plus portés</h2>${hb(cnt(L, p => p.first).slice(0, 8))}</section><section><h2>Noms les plus présents</h2>${hb(cnt(L, p => p.s).slice(0, 8))}</section><section><h2>Métiers</h2>${hb(jobs.slice(0, 8))}</section>
      <section><h2>Âge moyen au décès</h2><ul class="fx">${[['nés avant 1800', 0, 1800], ['nés entre 1800 et 1899', 1800, 1900], ['nés depuis 1900', 1900, 3000]].map(([t, a, b]) => [t, avg(a, b)]).filter(x => x[1]).map(([t, [n, c]]) => `<li><b>${n} ans</b><span>${t} (${pl(c, 'personne')})</span></li>`).join('')}</ul></section>
      <section><h2>Les plus longues vies</h2><div class="rows">${life.slice(0, 5).map(x => row(x.p, `${fage(x.a)} · ${years(x.p)}`)).join('')}</div></section>
      <section><h2>Nos doyens</h2><div class="rows">${old.map(p => row(p, fage(age(p)))).join('')}</div></section>
      <section><h2>Les plus grandes fratries</h2><ul class="fx">${fams.map(f => `<li><b>${f.ch.length} enfants</b><span>${[f.h, f.w].map(i => P.get(i)).filter(Boolean).map(p => `<button class="lk" data-p="${p.id}">${esc(p.short)}</button>`).join(' et ')}</span></li>`).join('')}</ul></section>
      <section><h2>Les plus longs mariages</h2><ul class="fx">${long.map(x => `<li><b>${x.n} ans</b><span><button class="lk" data-p="${x.a.id}">${esc(x.a.short)}</button> et <button class="lk" data-p="${x.b.id}">${esc(x.b.short)}</button></span></li>`).join('')}</ul></section></div>`;
  },

  completer(m) {
    const K = [['nom', 'Nom ou prénom', p => !known(p)], ['naissance', 'Naissance', p => !p.birth?.date], ['photo', 'Photo', p => !p.ph.length && (p.est ?? 0) > 1870], ['parents', 'Parents', p => !parents(p).length]];
    m.innerHTML = `<h1>À compléter</h1><p>Vous connaissez une réponse ? Ouvrez la fiche et choisissez « Signaler une correction ».</p><div class="flt">${seg('fk', K.map(k => [k[0], `${k[1]} (${all().filter(k[2]).length})`]), 'photo', 'Information manquante')}</div><div class="dir"><section><h2></h2><div class="rows"></div></section></div>`;
    const run = () => { const k = K.find(x => x[0] === $('[name=fk]:checked', m).value), l = all().filter(k[2]).sort((a, b) => (b.est ?? 0) - (a.est ?? 0)); $('.dir h2', m).textContent = pl(l.length, 'fiche'); $('.dir .rows', m).innerHTML = l.map(p => { const k = parents(p), s = spouses(p)[0]; return row(p, [years(p), k.length ? `enfant ${deName(k[0].short)}` : s ? `en couple avec ${s.short}` : ''].filter(Boolean).join(' · ')); }).join(''); };
    $('.flt', m).addEventListener('change', run); run();
  },
};
boot();
