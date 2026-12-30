# Spécifications techniques

## Technologies

| Rôle | Choix |
|---|---|
| Serveur | Node.js 24 (22 au minimum), Express 4 |
| Base de données | SQLite (`better-sqlite3`), un seul fichier |
| Pages | HTML rendu par le serveur avec EJS (fichiers `.html`) |
| Carte | PixiJS 8, WebGL |
| Envoi d'images | `multer` |
| Tests | Mocha et Supertest |

Il n'y a ni framework côté navigateur, ni étape de compilation.

## Organisation du code

| Dossier | Rôle |
|---|---|
| `routes/index.js` | Toutes les adresses du site |
| `controllers/` | Validation, droits, réponses |
| `models/` | Accès à la base ; `position.js` et `disposition.js` placent les éléments sur la carte |
| `middleware/` | Session et droits (`auth.js`), lecture des formulaires (`contenu.js`), fichiers envoyés (`fichiers.js`), freins contre les abus (`limites.js`), compteur (`visites.js`) |
| `views/` | Pages et panneaux ; morceaux communs dans `views/partials/` |
| `public/` | Styles, carte (`carte.js`), dessin des éléments (`noeuds.js`), œuvres autour d'un thème ouvert (`groupe.js`), frise chronologique (`frise.js`), noms qui s'écartent (`ecarts.js`) |
| `config/` | Schéma, migration, données de départ |
| `scripts/` | Compte administrateur, import Notion |
| `deploiement/` | Installation sur un serveur |
| `data/` | Base et fichiers ; **exclu de git** |

## Base de données

```mermaid
erDiagram
  users ||--o{ sessions : ouvre
  users |o--o{ oeuvres : ajoute
  users ||--o{ posts : publie
  users ||--o{ comments : ecrit
  users ||--o{ links : trace
  oeuvres ||--o{ oeuvre_themes : ""
  themes ||--o{ oeuvre_themes : ""
  posts ||--o{ post_themes : ""
  themes ||--o{ post_themes : ""
  themes ||--o{ medias : contient
  users |o--o{ medias : ajoute
  posts |o--o{ comments : recoit
  oeuvres |o--o{ comments : recoit
  themes |o--o{ comments : recoit
```

| Table | Colonnes principales |
|---|---|
| `users` | `pseudo` (unique), `mot_de_passe` (haché), `role` (`user` ou `admin`), `email` et `telephone` (facultatifs, vides par défaut) |
| `sessions` | `jeton` (empreinte), `user_id`, `expire_le` |
| `themes` | `nom` (unique), `couleur`, `categorie`, `x`, `y` |
| `oeuvres` | `user_id` (facultatif), `titre`, `auteur`, `edition`, `date`, `support`, `lien`, `texte`, `image`, `pdf` (fichiers dans `data/medias`), `x`, `y` |
| `oeuvre_themes` | `oeuvre_id`, `theme_id` |
| `post_themes` | `post_id`, `theme_id` (de 2 à 4 par post, vérifié à l'enregistrement) |
| `medias` | `theme_id`, `user_id` (membre) ou `notion_id` (import), `type`, `titre`, `texte`, `url`, `fichier`, `ordre` |
| `posts` | `user_id`, `titre`, `type`, `texte`, `url`, `image`, `x`, `y` |
| `positions_membres` | `user_id`, `theme_id`, `x`, `y` : places vues par ce membre seul |
| `comments` | `user_id`, `post_id`, `oeuvre_id` ou `theme_id` (un seul, ou aucun), `texte`, `x`, `y` |
| `links` | `user_id`, source et cible (type et identifiant), `type`, `texte`, `url`, `image` |

- `medias.type` vaut `image`, `video`, `son`, `document`, `texte` ou `lien`.
- Le couple `theme_id` et `notion_id` est unique : c'est ce qui évite les doublons à l'import.
- Les extrémités d'un trait peuvent être de plusieurs types ; des déclencheurs SQL suppriment donc les traits avec leurs éléments.

### Versions du schéma

`PRAGMA user_version` donne la version. Au démarrage, `config/database.js` applique `schema.sql` (version 1) à une base neuve, puis `medias.sql` (version 2), `medias-membres.sql` (version 3), `commentaires-themes.sql` (version 4), `oeuvres-contenu.sql` (version 5), `parametres-admin.sql` (version 6), `carte-personnelle.sql` (version 7), `posts-themes.sql` (version 8), `contact-utilisateurs.sql` (version 9), `visites.sql` (version 10) et `images-decrites.sql` (version 11) si nécessaire. Pour une version 12, ajouter un fichier SQL qui se termine par `PRAGMA user_version = 12` et l'ajouter à la liste `MIGRATIONS` de `database.js`.

## Adresses

« Connecté » : compte requis. « Auteur » : la personne qui a créé l'élément.

| Méthode et adresse | Accès |
|---|---|
| `GET /` , `GET /api/carte` | tous |
| `POST /api/positions` | connecté, selon les droits de déplacement ; pour un thème, un membre n'écrit que dans `positions_membres` |
| `DELETE /api/positions` | connecté : oublie ses propres places |
| `POST /api/traits` | connecté |
| `DELETE /api/traits/:id` | auteur ou administrateur |
| `GET` et `POST` `/inscription`, `/connexion` | tous |
| `POST /deconnexion` | tous |
| `GET` et `POST` `/compte` | connecté : son propre e-mail et son propre téléphone |
| `GET /themes`, `/themes/:id`, `/themes/:id/panneau` | tous |
| `GET /themes/:id/medias/create`, `POST /themes/:id/medias` | connecté |
| `POST /medias/:id/delete` | auteur ou administrateur |
| `GET /oeuvres`, `/oeuvres/:id`, `/oeuvres/:id/panneau` | tous |
| `GET /oeuvres/create`, `POST /oeuvres` | connecté |
| `GET` et `POST` `/oeuvres/:id/update`, `POST /oeuvres/:id/delete` | auteur ou administrateur |
| `GET /posts`, `/posts/:id`, `/posts/:id/panneau` | tous |
| `GET /posts/create`, `POST /posts` | connecté |
| `GET` et `POST` `/posts/:id/update` | auteur |
| `POST /posts/:id/delete` | auteur ou administrateur |
| `GET /comments`, `/comments/create`, `POST /comments` | connecté |
| `GET /comments/:id/panneau` | tous |
| `GET` et `POST` `/comments/:id/update` | auteur |
| `POST /comments/:id/delete` | auteur ou administrateur |
| `GET /admin/:section`, `POST /admin/themes`, `/admin/themes/:id/update`, `/admin/themes/:id/delete`, `/admin/liens/:id/update`, `/admin/traits/:id/delete`, `/admin/relations/:a/:b/delete` et `/retablir`, `/admin/users/:id/delete` | administrateur |
| `GET /recherche`, `GET /mentions-legales`, `GET /aide` | tous |
| `GET /uploads/*`, `GET /medias/*` | tous |

Les adresses `/panneau` renvoient un fragment HTML, affiché dans le panneau de la carte.

## Disposition de la carte

- **Ajout d'un élément** : il prend la première place libre, en spirale autour de ses thèmes ou de ce qu'il commente.
- **Hiérarchie** (`models/Hierarchie.js`) : calcule le niveau, la couleur et le parent de chaque thème, et les relations. Les réglages sont dans `config/hierarchie.json`, modifiable sans programmer ; redémarrer le site ensuite.
- **Ambiances** (`models/Ambiance.js`) : fond, police, bordure ou bandes illustrées de la fiche de certains thèmes, et de ceux qui leur sont liés. Certains thèmes ont aussi un dessin tout en bas (`fins`, images dans `public/img/fins/`). Thèmes concernés : `config/ambiances.json` ; couleurs et polices : `public/css/ambiances.css`. Les polices sont servies par le site, sans appel à Google.
- **Recherche** (`models/Recherche.js` rassemble le contenu, `models/mots.js` compare les mots) : relit tout le contenu à chaque demande, sans index à entretenir. Les synonymes (`groupes`) et les familles du général au précis (`familles`) sont dans `config/synonymes.json`, modifiable sans programmer ; redémarrer le site ensuite.
- **Corps** (`public/js/silhouette.js`) : contour affiché au-delà de 30 thèmes. Place et taille des noms : `silhouette` dans `config/hierarchie.json`.
- **Aperçus** (`models/Apercu.js`, `scripts/apercus.js`) : vignettes des images pour le carrousel (outil `vipsthumbnail`, environnement Pixi `apercus`, 360 pixels en WebP), première page des PDF (outil `pdftoppm`) et image des liens (balise `og:image`, ou quatre miniatures d'un dossier Drive public). Ils sont fabriqués à l'avance dans `data/apercus/`, avec `index.json` : les visiteurs ne contactent aucun autre site. Le script refuse les adresses internes et s'arrête après 15 secondes par page.
- **Dossiers Drive** : `npm run dossiers-drive` crée les liens décrits dans `data/dossiers-drive.json` (hors de Git) et les thèmes manquants. Lancer ensuite `npm run hierarchie`.
- **Redisposition complète** (`models/disposition.js`) : les thèmes se rangent par catégorie et se rapprochent de ceux auxquels ils sont reliés ; les petits thèmes et les œuvres se placent autour, sans recouvrement. Elle remplace les positions choisies à la main. Elle est lancée par `npm run hierarchie`, qui crée aussi les émotions manquantes, et par `import-notion -- --carte`.

## Sécurité

- **Mots de passe** hachés avec `scrypt` et un sel propre à chaque compte.
- **Sessions** de 30 jours, dans un cookie `HttpOnly` et `SameSite=Lax`, `Secure` en HTTPS. La base ne garde que l'empreinte du jeton.
- **Connexion et inscription** limitées à 30 essais par 15 minutes et par adresse IP.
- **Publications** d'un membre limitées à 60 par heure ; envois refusés s'il reste moins de 2 Go sur le disque.
- **Requêtes d'autres sites** : une écriture dont l'origine n'est pas le site est refusée.
- **Politique de contenu (CSP)** : seuls les scripts du site s'exécutent ; seuls les lecteurs `youtube-nocookie.com` et `player.vimeo.com` peuvent être intégrés.
- **Images et sons envoyés** : type vérifié sur le contenu du fichier, nom remplacé par un identifiant aléatoire.
- **Fichiers importés** : seuls les images, sons, vidéos et PDF s'ouvrent dans le navigateur ; HTML, tableurs et autres se téléchargent.
- **Contenus affichés** échappés par EJS.

## Réglages

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port du site |
| `HOST` | toutes les adresses | `127.0.0.1` en ligne : seul le proxy HTTPS accède au site |
| `DATA_DIR` | `data/` | Dossier de la base et des fichiers |
| `TRUST_PROXY` | aucun | `1` derrière un proxy HTTPS |
| `ADMIN_PASSWORD` | généré | Mot de passe du compte créé par `npm run admin` |

## Données et sauvegarde

`data/` contient `artemotion.db`, `uploads/` (images des membres) et `medias/` (fichiers de Notion et des membres). Une sauvegarde complète comprend ces trois éléments, copiés site arrêté. `npm run sauvegarde` copie, site ouvert ou non, la base, `uploads/`, `config/hierarchie.json`, `config/synonymes.json` et `dossiers-drive.json` dans `data/sauvegardes/<date>/`, mais pas `medias/`. La restauration est décrite dans le [README](../README.md#sauvegarder-et-restaurer). Le dossier n'est pas dans git : il faut le transférer à part vers un serveur, ou relancer l'import sur place.
