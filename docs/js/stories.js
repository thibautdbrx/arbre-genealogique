// Questions du questionnaire flash. Trois formulations : au passé, au présent, et pour soi.
import { deName } from './kin.js';
const Q = [
  ['Caractère', 'mots', 'En trois mots', 'Comment décrire {n} en trois mots ?', '', 'Comment vous décririez-vous en trois mots ?'],
  ['Caractère', 'expression', 'Expression favorite', 'Quelle expression revenait souvent dans la bouche {d} ?', 'Quelle expression revient souvent dans la bouche {d} ?', 'Quelle expression répétez-vous souvent ?'],
  ['Caractère', 'manie', 'Petites habitudes', 'Quelle habitude faisait tout de suite reconnaître {n} ?', 'Quelle habitude fait tout de suite reconnaître {n} ?', 'Quelle est votre petite manie ?'],
  ['Caractère', 'talent', 'Talent', 'Quel était le talent {d} ?', 'Quel est le talent {d} ?', 'Quel est votre talent ?'],
  ['Caractère', 'rire', 'Fous rires', 'Qu’est-ce qui faisait rire {n} ?', 'Qu’est-ce qui fait rire {n} ?', 'Qu’est-ce qui vous fait rire ?'],
  ['Enfance', 'jeux', 'Jeux d’enfance', 'À quoi jouait {n} dans son enfance ?', '', 'À quoi jouiez-vous dans votre enfance ?'],
  ['Enfance', 'maison', 'Maison d’enfance', 'Où a grandi {n}, et comment était la maison ?', '', 'Où avez-vous grandi, et comment était la maison ?'],
  ['Enfance', 'betise', 'Bêtise mémorable', 'Quelle est la bêtise la plus mémorable {d} ?', '', 'Quelle est votre bêtise la plus mémorable ?'],
  ['Enfance', 'ecole', 'École', 'Que sait-on des années d’école {d} ?', '', 'Quel souvenir gardez-vous de l’école ?'],
  ['Goûts', 'plat', 'Plat préféré', 'Quel était le plat préféré {d} ?', 'Quel est le plat préféré {d} ?', 'Quel est votre plat préféré ?'],
  ['Goûts', 'recette', 'Recette à transmettre', 'Quelle recette {d} faut-il transmettre ?', '', 'Quelle recette voulez-vous transmettre ?'],
  ['Goûts', 'musique', 'Musique', 'Quelle chanson fait penser à {n} ?', '', 'Quelle chanson vous accompagne depuis toujours ?'],
  ['Goûts', 'passions', 'Passions', 'Quelles étaient les passions {d} ?', 'Quelles sont les passions {d} ?', 'Quelles sont vos passions ?'],
  ['Goûts', 'lieu', 'Lieu préféré', 'Quel endroit comptait beaucoup pour {n} ?', 'Quel endroit compte beaucoup pour {n} ?', 'Quel endroit compte beaucoup pour vous ?'],
  ['Parcours', 'travail', 'Travail', 'Que racontait {n} de son travail ?', 'Que raconte {n} de son travail ?', 'Que raconteriez-vous de votre travail ?'],
  ['Parcours', 'rencontre', 'Rencontre', 'Quelle est l’histoire d’amour {d} ? Où, quand, comment ?', '', 'Comment avez-vous rencontré l’amour ?'],
  ['Parcours', 'epoque', 'Événement marquant', 'Quel grand événement a marqué la vie {d} ?', '', 'Quel grand événement a marqué votre vie ?'],
  ['Parcours', 'fierte', 'Fierté', 'Quelle était la plus grande fierté {d} ?', 'Quelle est la plus grande fierté {d} ?', 'De quoi êtes-vous le plus fier ou la plus fière ?'],
  ['En famille', 'souvenir', 'Souvenir partagé', 'Quel souvenir gardez-vous avec {n}, ou vous a-t-on raconté ?', '', 'Quel est votre plus beau souvenir de famille ?'],
  ['En famille', 'fetes', 'Jours de fête', 'Comment se passaient les fêtes avec {n} ?', 'Comment se passent les fêtes avec {n} ?', 'Quelle fête de famille vous a marqué ?'],
  ['En famille', 'conseil', 'Conseil', 'Quel conseil {d} faut-il retenir ?', '', 'Quel conseil donneriez-vous aux plus jeunes ?'],
  ['En famille', 'objet', 'Objet fétiche', 'Quel objet rappelle {n} ?', '', 'Quel objet de famille gardez-vous précieusement ?'],
  ['En famille', 'histoire', 'Autre histoire', 'Quelle autre histoire faut-il raconter sur {n} ?', '', 'Quelle autre histoire voulez-vous raconter ?'],
].map(([theme, k, title, past, now, self]) => ({ theme, k, title, past, now: now || past, self }));
export const QUESTIONS = Q, THEMES = [...new Set(Q.map(q => q.theme))];
export const questionOf = k => Q.find(q => q.k === k) ?? { k, title: k, theme: 'En famille', past: k, now: k, self: k };
export function ask(q, p, me) {
  const n = p.first || 'cette personne'; return (p === me ? q.self : p.alive ? q.now : q.past).replace('{n}', n).replace('{d}', deName(n));
}
/* Six questions : d'abord celles sans réponse, en variant les thèmes. */
export function draw(p, skip = new Set(), n = 6) {
  const done = new Set((p.qa ?? []).map(x => x.q)), mix = l => l.map(q => [Math.random(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]), out = [];
  const pool = mix(Q.filter(q => !skip.has(q.k) && !done.has(q.k))), rest = mix(Q.filter(q => !skip.has(q.k) && done.has(q.k)));
  while (out.length < n && pool.length) { const used = new Set(out.slice(-(THEMES.length - 1)).map(q => q.theme)), i = Math.max(0, pool.findIndex(q => !used.has(q.theme))); out.push(...pool.splice(i, 1)); }
  return [...out, ...rest].slice(0, n);
}
export const byTheme = qa => THEMES.map(t => [t, (qa ?? []).filter(x => questionOf(x.q).theme === t)]).filter(x => x[1].length);
