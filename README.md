# Artemotion

Une mindmap d'œuvres (livres, BD, peintures…) reliées par des traits à de grands thèmes : amour, joie, corps, pieds, mains, western, policier.

Les spécifications complètes sont dans [docs/](docs/README.md).

## Démarrer

Avec [pixi](https://pixi.sh), qui fournit Node.js :

```sh
pixi run install
pixi run start
```

Ou avec Node.js 22 ou plus récent déjà installé (24 conseillé) : `npm ci` puis `npm start`.

Le site est sur http://localhost:3000. Au premier démarrage, la base est créée dans `data/` avec les sept thèmes et dix œuvres d'exemple.

Si vous passez d'un Node.js à l'autre, relancez l'installation : le module SQLite dépend de la version.

### Compte administrateur

```sh
pixi run admin monpseudo      # ou : npm run admin -- monpseudo
```

La commande crée le compte et affiche son mot de passe, ou promeut un compte existant.

### Tests

`pixi run test` ou `npm test`

## Qui peut faire quoi

| | Visiteur | Membre | Administrateur |
|---|---|---|---|
| Voir et filtrer la carte | oui | oui | oui |
| Ajouter une œuvre, un post, un commentaire | | oui | oui |
| Modifier ou supprimer une œuvre | | les siennes | toutes |
| Modifier un thème ou un lien, supprimer un thème ou un compte (bouton « ⚙️ Gestion ») | | | oui |
| Modifier un post | | les siens | les siens |
| Supprimer un post | | les siens | tous |
| Modifier, déplacer un commentaire | | les siens | les siens |
| Supprimer un commentaire | | les siens | tous |
| Ajouter un média à un thème | | oui | oui |
| Supprimer un média | | les siens | tous |
| Déplacer un thème, tracer un trait entre deux thèmes | | pour lui seul | pour tout le monde |
| Tracer un autre trait | | oui | oui |
| Supprimer un trait | | les siens | tous |
| Ajouter ou supprimer un thème, supprimer un compte | | | oui |
| Voir et corriger les images décrites (« ⚙️ Gestion », « Images décrites ») | | | oui |
| Voir le compteur de clics (« ⚙️ Gestion », « Visites ») | | | oui |
| Voir l'e-mail et le téléphone d'un compte | | les siens | tous |

L'e-mail et le téléphone sont facultatifs. Chacun les donne à l'inscription ou dans « Mon compte », où il peut aussi les effacer. Les administrateurs les voient dans « ⚙️ Gestion », « Utilisateurs ». Le site n'envoie pas de message lui-même.

Un post est relié à 2 thèmes au moins et 4 au plus, choisis dans son formulaire.

Traits possibles : thème et thème, post et thème, commentaire et thème, commentaire et œuvre. Un trait peut porter un texte, un lien ou une image.

## Organisation

- `models/` : accès à la base SQLite
- `controllers/` : validation, droits, réponses
- `views/` : pages `.html` (syntaxe EJS), dont `create.html` et `update.html` pour les œuvres, posts et commentaires
- `routes/index.js` : toutes les adresses du site
- `public/js/` : la carte WebGL, dessinée avec PixiJS
- `config/` : schéma et données de départ

### Lire le code

Chaque fichier commence par une explication : à quoi il sert et ce qu'il utilise. Chaque fonction ou objet important a la sienne, juste au-dessus. Pour suivre un exemple complet, celui d'un post, lisez dans cet ordre :

1. `app.js` : le départ, avec un petit lexique des mots du code.
2. `routes/index.js` : quelle adresse appelle quelle fonction.
3. `controllers/postController.js` : ce qui se passe quand on publie un post.
4. `models/Post.js` : comment il est enregistré dans la base.
5. `views/posts/_detail.html` : comment il s'affiche. Le lexique des pages est dans `views/partials/header.html`.

Une ligne qui commence par `//` est une explication : l'ordinateur ne la lit pas.

## Mettre à jour les aperçus

À la fin de la page d'un thème, le site montre la première page des PDF et une image des liens qui en proposent une. Après l'ajout de PDF ou de liens, lancez :

```
pixi run -e apercus apercus           # seulement ce qui manque
pixi run -e apercus apercus --tout    # tout refaire
pixi run -e apercus apercus --images  # seulement les images réduites du carrousel, sans contacter aucun site
```

Les images vont dans `data/apercus/`, hors de Git. Une image ajoutée depuis s’affiche en entier dans le carrousel, jusqu’au prochain lancement. Les pages sont lues sans connexion : un dossier Drive privé ou un site qui refuse n'aura pas d'aperçu.

## Sauvegarder et restaurer

```sh
npm run sauvegarde            # ou : pixi run sauvegarde
```

La commande crée un dossier daté dans `data/sauvegardes/`. Il contient la base (comptes, thèmes, positions, œuvres, traits, commentaires), les images des membres et les réglages de la carte, de la recherche et des dossiers Drive. **Les médias de `data/medias/` n'y sont pas** : ils pèsent plusieurs Go, copiez ce dossier à part. Gardez aussi une copie sur un autre disque.

Pour restaurer :

1. Arrêtez le site et faites une sauvegarde de l'état actuel.
2. Dans `data/`, supprimez `artemotion.db-wal` et `artemotion.db-shm` s'ils existent.
3. Copiez `artemotion.db`, `dossiers-drive.json` et `uploads/` de la sauvegarde vers `data/`.
4. Copiez `hierarchie.json` et `synonymes.json` vers `config/`.
5. Relancez le site.

## Mettre en ligne

Le guide pas à pas est dans [docs/mise-en-ligne.md](docs/mise-en-ligne.md).

## Réglages

`PORT` (3000), `DATA_DIR` (`data/`), `TRUST_PROXY=1` derrière un proxy HTTPS, `HOST` (`127.0.0.1` pour refuser les accès directs).
