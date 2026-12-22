# Import de la base Notion

Le script `scripts/import-notion.js` lit la base Notion **publique** du projet et la copie dans le site. Il ne modifie jamais Notion.

## Commandes

```sh
npm run import-notion                         # liste les pages disponibles
npm run import-notion -- visage melancolie    # importe ces pages et leurs fichiers
npm run import-notion -- "bras mains"         # guillemets si le nom contient une espace
npm run import-notion -- --tout               # importe toutes les pages (environ 8,4 Go)
npm run import-notion -- --carte              # crée les œuvres des tableaux, puis redispose la carte
```

Pour tout reconstruire sur une nouvelle machine : `--tout`, puis `--carte`.

Sauvegardez `data/artemotion.db` avant un import important.

## Correspondance

| Notion | Site |
|---|---|
| Page | Thème, nom en minuscules |
| Premier tag de la page | Catégorie du thème |
| Pages de même nom | Un seul thème |
| Sous-page | Contenu ajouté au thème de la page |
| Image | Média « image » |
| Vidéo ou contenu intégré YouTube ou Vimeo | Média « vidéo » |
| Fichier audio | Média « son » |
| PDF ou fichier joint | Média « document » |
| Paragraphes, listes et tableaux qui se suivent | Un seul média « texte » ; un titre en commence un nouveau |
| Signet, contenu intégré, adresse seule sur une ligne | Média « lien » |
| Dossier Google Drive | Média « lien » ; son contenu n'est pas copié |
| Ligne d'un tableau Auteur / Titre / Édition / Année / Support | Œuvre, avec `--carte` |

## Règles pour les œuvres

- Une ligne sans titre ou sans auteur, ou dont le titre est une adresse web, est écartée.
- Une même œuvre dans plusieurs tableaux donne une seule fiche reliée à chaque thème. Deux lignes désignent la même œuvre si le titre est identique (sans tenir compte des accents ni des majuscules) et si l'auteur est compatible, ou si le titre fait au moins 12 caractères.
- Sans année exploitable, la date devient « date inconnue ». Sans support reconnu, il devient « Autre ».
- Un tableau sans en-tête est lu si ses lignes contiennent une année ou un support reconnaissable.

## Relancer l'import

- Les fichiers déjà copiés ne sont pas retéléchargés et rien n'est dupliqué.
- Les textes d'un thème sont remplacés par ceux de Notion.
- Un média retiré de Notion reste sur le site.
- Les médias ajoutés par les membres ne sont pas touchés.
- Un thème, une œuvre ou un média de Notion supprimés du site **reviennent** s'ils sont toujours dans Notion. Une œuvre dont on a changé le titre peut être recréée.
- `--carte` annule les déplacements faits à la main.
- Une page ou un fichier en échec n'arrête pas les autres ; relancer la commande réessaie.

## Dernier import : 22 décembre 2026

| Élément | Nombre |
|---|---|
| Thèmes sur le site | 148 |
| Œuvres | 183, dont 10 exemples de départ |
| Images | 3 157 |
| Vidéos | 718 |
| Textes | 549 |
| Sons | 456 |
| Documents | 374 |
| Liens | 353 |

Non importés :

- trois fichiers vides dans Notion : `processedGTRFEZ` (beauté), `IMG_20211221_155014` (13 renaissance), `14.html` (14 gothique) ;
- trois pages vides : relations a distance, disney, futur ;
- les bases intégrées de « contrarié » et « policier », et les renvois de « action » et « tristesse souffrance » ;
- 210 lignes de tableaux sans titre ou auteur exploitable.

## Fragilité connue

Le script utilise l'interface interne des pages publiques de Notion, qui n'est pas documentée et peut changer sans préavis. La page doit rester publique. Les identifiants de l'espace et de la base sont en tête du script.
