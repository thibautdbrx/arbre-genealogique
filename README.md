# Arbre de famille

Site statique pour parcourir un arbre généalogique. Le site est dans `docs/` : HTML, CSS et JavaScript, sans dépendance.

## Confidentialité

L'arbre et les photos sont publiés **chiffrés** (AES-256, clé dérivée du mot de passe familial). Sans le mot de passe, les fichiers de `docs/data` sont illisibles.
L'arbre d'origine, les photos, le mot de passe et l'outil de mise à jour ne sont pas dans ce dépôt.

## Voir le site en local

`npm start`, puis http://localhost:8137

## Mise en ligne avec GitHub Pages

Settings → Pages → Deploy from a branch → `main`, dossier `/docs`.
