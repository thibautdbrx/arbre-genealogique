# Arbre de famille

Site statique pour parcourir un arbre généalogique. Le site est dans `docs/` : HTML, CSS et JavaScript, sans dépendance.

## Confidentialité

L'arbre et les photos sont publiés **chiffrés** (AES-256, clé dérivée du mot de passe familial). Sans le mot de passe, les fichiers de `docs/data` sont illisibles.
Ne publiez jamais `arbre.config.json`, le fichier `.ged` ni le dossier de photos : ils sont exclus par `.gitignore`.

## Mettre l'arbre à jour

1. Exportez l'arbre depuis Heredis (GEDCOM avec médias) et placez le `.ged` et son dossier `…-Medias` à la racine.
2. Lancez `npm run build` (Node 20.11 ou plus récent ; les photos sont réduites avec `sips`, fourni avec macOS).
3. Publiez les changements de `docs/`.

Au premier lancement, `arbre.config.json` est créé :

- `motDePasse` : à transmettre à la famille. Majuscules, accents et tirets ne comptent pas. Gardez au moins 4 mots.
- `titre` : titre du site (par défaut « Famille » + le nom de la première personne).
- `contact` : adresse e-mail qui reçoit les corrections (facultatif, chiffrée elle aussi).

Changer le mot de passe protège les nouvelles versions ; les anciennes restent dans l'historique git avec l'ancien mot de passe.

## Voir le site en local

`npm start`, puis http://localhost:8137

## Mise en ligne avec GitHub Pages

Settings → Pages → Deploy from a branch → `main`, dossier `/docs`.
