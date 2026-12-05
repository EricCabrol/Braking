# Freinage / Braking — module de formation interactif

Site statique, sans étape de compilation. Bilingue FR/EN.

## Lancer en local

Les pages chargent des modules JavaScript et des fichiers 3D : il faut un petit serveur
(ouvrir `index.html` en double-cliquant ne fonctionne pas).

    python -m http.server 8123

puis ouvrir http://localhost:8123.

## Organisation

    index.html, text.fr.json, text.en.json   page d'accueil (parcours)
    course.json                              liste et ordre des chapitres, prérequis, statut
    assets/css/tokens.css                    design system "Ferrari-inspired (Eric)" en variables CSS
    assets/css/site.css                      composants partagés
    assets/css/lab.css                       laboratoire 3D (scène, HUD, panneau) et graphiques, commun aux chapitres
    assets/js/shell.js                       langue, en-tête, prérequis, précédent/suivant, progression
    assets/js/car-stage.js                   scène 3D réutilisable (voiture, sol, caméras)
    assets/models/                           modèles glTF + CREDITS.md (licences)
    assets/img/                              images (SVG) + CREDITS.md
    chapters/<id>/                           un dossier par chapitre : index.html, chapter.js/css, text.fr.json, text.en.json
    vendor/                                  three.js r170, MathJax 3 (sortie SVG) : copiés en local, pas de CDN

## Ajouter un chapitre

1. Créer `chapters/<id>/` sur le modèle de `chapters/weight-transfer/` ou `chapters/brake-balance/`
   (lier `lab.css` avant le `chapter.css` du chapitre).
2. Mettre le texte dans `text.fr.json` / `text.en.json` (HTML et TeX `$...$`, `$$...$$` acceptés),
   et marquer les éléments de la page avec `data-i18n="clé"`.
3. Passer le chapitre en `"status": "ready"` dans `course.json`.

## Crédits

- Modèle 3D Alpine A110 : Mona x Supercars, CC BY 4.0 (voir `assets/models/CREDITS.md`).
- Silhouette 2D Alpine A110 : @Sabu8_1298558 (Printables), CC BY-NC-SA 4.0, retournée et complétée (voir `assets/img/CREDITS.md` : usage non commercial uniquement).
- three.js (MIT), MathJax (Apache 2.0), police Inter (SIL OFL) : licences dans `vendor/` et `assets/fonts/`.
