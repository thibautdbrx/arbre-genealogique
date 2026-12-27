#!/usr/bin/env node
// Convertit l'export GEDCOM + les photos en données chiffrées pour le site (docs/data).
// Usage : node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { MOTS } from './mots.mjs';
import { normalizePassword } from '../docs/js/crypto.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'docs/data');
const CONF = path.join(ROOT, 'arbre.config.json');
const ITER = 600_000;

/* ---------- Configuration privée (jamais publiée) ---------- */
let conf = fs.existsSync(CONF) ? JSON.parse(fs.readFileSync(CONF, 'utf8')) : null;
if (!conf) {
  const mots = Array.from({ length: 6 }, () => MOTS[crypto.randomInt(MOTS.length)]);
  conf = { motDePasse: mots.join('-'), titre: '', contact: '' };
  fs.writeFileSync(CONF, JSON.stringify(conf, null, 2) + '\n', { mode: 0o600 });
  console.log('→ arbre.config.json créé avec un mot de passe familial aléatoire.');
}
const password = normalizePassword(conf.motDePasse || '');
if (password.length < 16) {
  console.error('Mot de passe trop court : les fichiers étant publics, utilisez au moins 16 caractères (4 mots ou plus).');
  process.exit(1);
}

/* ---------- Lecture GEDCOM ---------- */
const ged = fs.readdirSync(ROOT).filter(f => /\.ged$/i.test(f)).sort((a, b) =>
  fs.statSync(path.join(ROOT, b)).mtimeMs - fs.statSync(path.join(ROOT, a)).mtimeMs)[0];
if (!ged) { console.error('Aucun fichier .ged à la racine du projet.'); process.exit(1); }
const rows = fs.readFileSync(path.join(ROOT, ged), 'utf8').replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
const records = []; const stack = [];
for (const line of rows) {
  const m = /^\s*(\d+) (?:(@[^@]+@) )?(\w+)(?: (.*))?$/.exec(line);
  if (!m) { if (line.trim() && stack.length) stack.at(-1).v += '\n' + line; continue; }
  const n = { id: m[2]?.replaceAll('@', ''), tag: m[3], v: m[4] ?? '', c: [] };
  const lvl = +m[1]; stack.length = lvl;
  (lvl ? stack[lvl - 1].c : records).push(n); stack.push(n);
}
const all = (n, t) => n.c.filter(x => x.tag === t);
const one = (n, t) => n.c.find(x => x.tag === t);
const val = (n, t) => one(n, t)?.v.trim() || undefined;
const text = n => n.v + n.c.map(x => x.tag === 'CONT' ? '\n' + x.v : x.tag === 'CONC' ? x.v : '').join('');
const ref = s => s?.replaceAll('@', '').trim() || undefined;

const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
function date(s) {
  if (!s) return undefined;
  const q = /^(ABT|CAL|EST|BEF|AFT|BET|FROM|TO|INT)\b/.exec(s)?.[1];
  const parts = [...s.matchAll(/(?:(\d{1,2}) )?(?:([A-Z]{3}) )?(\d{3,4})\b/g)];
  if (!parts.length) return undefined;
  const [, d, m, y] = parts[0];
  const o = { y: +y };
  if (m && MONTHS.includes(m)) { o.m = MONTHS.indexOf(m) + 1; if (d) o.d = +d; }
  if (q) o.q = q;
  if (parts[1]) o.y2 = +parts[1][3];
  return o;
}
// Coordonnées erronées dans l'export Heredis : « Nom|code postal » → [latitude, longitude]
const COORDS = { 'Latour|6761': [49.557, 5.617] };
const places = []; const placeIdx = new Map();
function place(ev) {
  const p = one(ev, 'PLAC'); if (!p?.v) return {};
  const [n, code, dep, reg, country, sub] = p.v.split(',').map(s => s.trim());
  if (!n) return {};
  const key = n + '|' + code;
  if (!placeIdx.has(key)) {
    const map = one(p, 'MAP');
    const num = s => s ? parseFloat(s.slice(1)) * (/^[SW]/.test(s) ? -1 : 1) : undefined;
    const cap = s => s && s[0] + s.slice(1).toLowerCase();
    placeIdx.set(key, places.length);
    places.push({ n, dep: dep || undefined, reg: reg || undefined, c: cap(country) || undefined,
      lat: COORDS[key]?.[0] ?? (map && num(val(map, 'LATI'))), lon: COORDS[key]?.[1] ?? (map && num(val(map, 'LONG'))) });
  }
  return { p: placeIdx.get(key), sub: sub || undefined };
}
const EV = { BIRT: 'birth', CHR: 'baptism', BAPM: 'baptism', DEAT: 'death', BURI: 'burial', CREM: 'burial', ADOP: 'adoption', MARR: 'marriage', DIV: 'divorce', EMIG: 'emigration', IMMI: 'immigration', NATU: 'naturalisation' };
const events = r => r.c.filter(x => EV[x.tag]).map(x => ({
  t: EV[x.tag], date: date(val(x, 'DATE')), time: val(x, 'TIME') ?? (one(x, 'DATE') && val(one(x, 'DATE'), 'TIME')),
  ...place(x), age: val(x, 'AGE'), note: [val(x, 'CAUS'), ...all(x, 'NOTE').map(text)].filter(Boolean).join(' · ') || undefined,
}));

const noteRecs = new Map(records.filter(r => r.tag === 'NOTE').map(r => [r.id, text(r)]));
const notes = r => all(r, 'NOTE').map(n => noteRecs.get(ref(n.v)) ?? text(n)).filter(Boolean).join('\n\n') || undefined;
const unknown = s => !s || /^[-_\s]*\?|SANS NOM|INCONNU/i.test(s);

const people = records.filter(r => r.tag === 'INDI').map(r => {
  const nm = one(r, 'NAME');
  const [, g0, s0] = /^([^/]*)\/?([^/]*)/.exec(nm?.v ?? '') ?? [];
  const g = val(nm, 'GIVN') ?? g0?.trim(), s = val(nm, 'SURN') ?? s0?.trim();
  const occ = val(r, 'OCCU');
  const objs = all(r, 'OBJE').sort((a, b) => (val(b, '_PRIM') === 'YES') - (val(a, '_PRIM') === 'YES'));
  return {
    id: r.id, g: unknown(g) ? '' : g, s: unknown(s) ? '' : s, sex: val(r, 'SEX'),
    nick: val(nm, 'NICK') ?? val(r, 'NICK'), occ: occ && !occ.startsWith('?') ? occ : undefined,
    note: notes(r), ev: events(r), ph: objs.map(o => ref(o.v)),
    famc: ref(val(r, 'FAMC')), fams: all(r, 'FAMS').map(f => ref(f.v)),
    adopted: val(r, '_FIL') === 'ADOPTED_CHILD' || undefined,
    god: all(r, 'ASSO').map(a => ({ id: ref(a.v), role: val(a, 'TITL') ?? val(a, 'RELA') })),
  };
});
const fams = records.filter(r => r.tag === 'FAM').map(r => ({
  id: r.id, h: ref(val(r, 'HUSB')), w: ref(val(r, 'WIFE')), ch: all(r, 'CHIL').map(c => ref(c.v)),
  st: val(r, '_UST'), ev: events(r), note: notes(r),
}));

/* ---------- Chiffrement (AES-256-GCM, clé PBKDF2) ---------- */
fs.mkdirSync(path.join(OUT, 'p'), { recursive: true });
const metaFile = path.join(OUT, 'meta.json');
// Le sel est conservé d'une génération à l'autre : seules les photos modifiées changent dans git.
const salt = fs.existsSync(metaFile) ? Buffer.from(JSON.parse(fs.readFileSync(metaFile)).salt, 'base64') : crypto.randomBytes(16);
const dk = crypto.pbkdf2Sync(password, salt, ITER, 64, 'sha256');
const key = dk.subarray(0, 32), mac = dk.subarray(32);
const hmac = b => crypto.createHmac('sha256', mac).update(b).digest();
function seal(buf) {
  const iv = hmac(buf).subarray(0, 12); // IV synthétique : même contenu → même fichier
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, c.update(buf), c.final(), c.getAuthTag()]);
}

/* ---------- Photos ---------- */
const mediaDirs = fs.readdirSync(ROOT, { withFileTypes: true }).filter(d => d.isDirectory() && /medias?$/i.test(d.name));
// Les noms accentués sont parfois abîmés par le zip : on compare sur les seuls caractères ASCII sûrs.
const loose = s => s.normalize('NFD').replace(/[^\w.() -]/g, '').toLowerCase()
  .replace(/^capture d_e*cran/, 'capture').replace(/ ae* (?=\d\d\.)/, ' ').replace(/\s+/g, ' ');
const disk = new Map();
for (const d of mediaDirs) for (const f of fs.readdirSync(path.join(ROOT, d.name))) disk.set(loose(f), path.join(ROOT, d.name, f));
if (disk.size !== mediaDirs.reduce((n, d) => n + fs.readdirSync(path.join(ROOT, d.name)).length, 0)) console.warn("Attention : des photos ont des noms trop proches, vérifiez leur attribution.");
let sips = true; try { execFileSync('which', ['sips']); } catch { sips = false; console.warn('sips absent : photos non redimensionnées.'); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arbre-'));
const size = f => { const s = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', f]).toString(); return [+/Width: (\d+)/.exec(s)[1], +/Height: (\d+)/.exec(s)[1]]; };
function resize(src, max, q) {
  const o = path.join(tmp, 'o.jpg');
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), '-Z', String(max), src, '--out', o], { stdio: 'pipe' });
  return fs.readFileSync(o);
}
const media = {}, thumbs = {}, keep = new Set(), missing = [];
const used = new Set(people.flatMap(p => p.ph));
for (const r of records.filter(r => r.tag === 'OBJE' && used.has(r.id))) {
  const name = (val(r, 'FILE') ?? '').split(/[\\/]/).pop();
  const src = disk.get(loose(name));
  if (!src) { missing.push(name); continue; }
  const note = notes(r);
  let full = fs.readFileSync(src), thumb = full, w, h;
  if (sips) {
    [w, h] = size(src);
    if (Math.max(w, h) > 1600) { full = resize(src, 1600, 82); }
    const k = Math.min(1, 190 / Math.min(w, h));
    thumb = resize(src, Math.round(Math.max(w, h) * k), 60);
  }
  const f = hmac(r.id + full.toString('latin1')).toString('hex').slice(0, 20) + '.bin';
  fs.writeFileSync(path.join(OUT, 'p', f), seal(full)); keep.add(f);
  thumbs[r.id] = thumb.toString('base64');
  media[r.id] = { f, w, h, note, date: date(val(r, '_DATE')), soft: /\bmort|décéd/i.test(note ?? '') || undefined };
}
fs.rmSync(tmp, { recursive: true });
for (const f of fs.readdirSync(path.join(OUT, 'p'))) if (!keep.has(f)) fs.unlinkSync(path.join(OUT, 'p', f));
for (const p of people) p.ph = p.ph.filter(i => media[i]);

const titre = conf.titre || 'Famille ' + (people[0].s[0] + people[0].s.slice(1).toLowerCase());
const data = { title: titre, contact: conf.contact || '', root: people[0].id, people, fams, places, media };
fs.writeFileSync(path.join(OUT, 'tree.bin'), seal(Buffer.from(JSON.stringify(data))));
fs.writeFileSync(path.join(OUT, 'thumbs.bin'), seal(Buffer.from(JSON.stringify(thumbs))));
fs.writeFileSync(metaFile, JSON.stringify({ v: 1, iter: ITER, salt: salt.toString('base64') }) + '\n');

console.log(`${ged}\n${people.length} personnes · ${fams.length} familles · ${places.length} lieux · ${keep.size} photos`);
if (missing.length) console.warn('Photos introuvables :', missing);
