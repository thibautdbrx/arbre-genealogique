import { S, P, search, years } from './model.js';
import { fetchOpen } from './crypto.js';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const I = {
  home: 'M3 11 12 4l9 7M5 10v10h14V10', tree: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4', people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2c0-3 3-5 7-5s7 2 7 5v2M16 3.5a4 4 0 0 1 0 7M18 14.500c2.500.7 4 2.300 4 4.500v2',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  book: 'M12 6c-2-1.500-5-2-9-2v14c4 0 7 .500 9 2 2-1.500 5-2 9-2V4c-4 0-7 .500-9 2zM12 6v14',
  photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 9h.01', map: 'M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21M12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5', cal: 'M4 5h16v16H4zM4 10h16M8 2v5M16 2v5',
  link: 'M5 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6M5 8v5h14v3', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', play: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 17h.01',
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4', show: 'M7 4l12 8-12 8z',
  pen: 'M4 20h4L20 8l-4-4L4 16zM13 7l4 4', more: 'M4 6h16M4 12h16M4 18h16', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5', x: 'M5 5l14 14M19 5 5 19', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', down: 'M6 9l6 6 6-6',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', print: 'M7 9V3h10v6M7 17H3V9h18v8h-4M7 14h10v7H7z', share: 'M12 15V3M8 7l4-4 4 4M5 12v9h14v-9', target: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14M12 2v5M12 17v5M2 12h5M17 12h5', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 3.500-6 8-6s8 2 8 6', dl: 'M12 3v12M8 11l4 4 4-4M4 20h16',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

export const thumb = id => S.thumbs[id] && 'data:image/jpeg;base64,' + S.thumbs[id];
export const portrait = p => p.pm && !S.data.media[p.pm]?.soft && p.ph.includes(p.pm) ? p.pm : p.ph.find(i => !S.data.media[i].soft && S.data.media[i].w / S.data.media[i].h < 1.6);
// Convention des généalogistes : carré = homme, rond = femme.
export function face(p, cls = '') {
  const m = portrait(p), t = m && thumb(m), k = p.sex === 'F' ? 'f' : p.sex === 'M' ? 'm' : 'u';
  return `<span class="face ${k} ${cls}">${t ? `<img src="${t}" alt="" draggable="false">` : `<i>${esc(((p.first[0] ?? '') + (p.s[0] ?? '')) || '?')}</i>`}</span>`;
}
const urls = new Map();
export function photo(id) { // photo pleine taille, déchiffrée à la demande
  if (S.data.media[id].src) return Promise.resolve(S.data.media[id].src); // photo d'une suggestion
  if (!urls.has(id)) {
    const j = fetchOpen(S.key, 'data/p/' + S.data.media[id].f).then(b => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })));
    j.catch(() => urls.delete(id)); urls.set(id, j);
  }
  return urls.get(id);
}
export const row = (p, sub, tag = 'button') => `<${tag} class="row" data-p="${p.id}">${face(p)}<span><b>${esc(p.name)}</b><small>${esc(sub ?? years(p))}</small></span></${tag}>`;

let tt;
export function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2800); }

let uid = 0;
/* Champ de recherche avec suggestions, utilisable au clavier. */
export function picker(el, { label, placeholder = 'Prénom, nom, métier, lieu…', value, onPick, sub, hideLabel, empty }) {
  const id = 'pk' + ++uid;
  el.classList.add('picker');
  el.innerHTML = `<label for="${id}" class="${hideLabel ? 'sr' : ''}">${esc(label)}</label><div class="field">${icon('search')}<input id="${id}" type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}l" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}"></div><div class="sugg" id="${id}l" role="listbox" hidden></div>`;
  const inp = $('input', el), box = $('.sugg', el); let res = [], cur = 0;
  if (value) inp.value = value.name;
  const close = () => { box.hidden = true; inp.setAttribute('aria-expanded', false); inp.removeAttribute('aria-activedescendant'); };
  const paint = () => { $$('.row', box).forEach((r, i) => { r.setAttribute('aria-selected', i === cur); if (i === cur) { r.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', r.id); } }); };
  const pick = p => { inp.value = p.name; close(); onPick(p); };
  const run = () => {
    const q = inp.value.trim(); if (!q) { close(); return; }
    res = search(q).slice(0, 12); cur = 0; box.hidden = false; inp.setAttribute('aria-expanded', true);
    box.innerHTML = res.length ? res.map((p, i) => row(p, [years(p), sub?.(p)].filter(Boolean).join(' · ')).replace('<button', `<button type="button" tabindex="-1" role="option" id="${id}o${i}"`)).join('') : `<p class="none">${empty ?? 'Aucune personne trouvée. Essayez seulement le prénom ou le nom.'}</p>`;
    paint();
  };
  inp.addEventListener('input', run);
  inp.addEventListener('focus', () => { inp.select(); });
  inp.addEventListener('keydown', ev => {
    if (box.hidden) return;
    if (ev.key === 'ArrowDown') { cur = Math.min(res.length - 1, cur + 1); paint(); ev.preventDefault(); }
    else if (ev.key === 'ArrowUp') { cur = Math.max(0, cur - 1); paint(); ev.preventDefault(); }
    else if (ev.key === 'Enter' && res[cur]) { pick(res[cur]); ev.preventDefault(); }
    else if (ev.key === 'Escape') { close(); ev.stopPropagation(); ev.preventDefault(); }
  });
  inp.addEventListener('blur', () => setTimeout(close, 150));
  box.addEventListener('mousedown', ev => ev.preventDefault());
  box.addEventListener('click', ev => { const b = ev.target.closest('[data-p]'); if (b) { ev.stopPropagation(); pick(P.get(b.dataset.p)); } });
  return { input: inp, set: p => { inp.value = p ? p.name : ''; } };
}
export function dialog(html, cls = '') {
  const d = document.createElement('dialog'); d.className = cls; d.innerHTML = html; document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.showModal(); return d;
}
