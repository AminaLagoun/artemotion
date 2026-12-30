# Feuille des paramètres

Tout ce qui se règle dans Artemotion, et où. Ce fichier est public : il ne contient ni mot de passe, ni lien d'invitation, ni adresse du serveur. Ces informations sont dans `data/parametres-prives.md`, qui reste hors de Git.

## Fichiers à modifier sans programmer

Après une modification, redémarrer le site.

| Fichier | Ce qu'il règle |
|---|---|
| `config/hierarchie.json` | La carte : émotions, couleurs des catégories, taille et parent des thèmes, relations, noms dans le corps. Lancer ensuite `pixi run npm run hierarchie`, qui **replace tous les éléments** |
| `config/ambiances.json` | Les thèmes dont la fiche a un fond, une police ou une bordure à part, et le dessin affiché à la fin de certains thèmes (`fins`). Les couleurs, les polices et le confort de lecture (`--taille`, `--interligne`, `--lettres`, `--mots`, `--epaisseur`), ainsi que les bandes illustrées (`--motif`, `--bande`, `--hauteur`), sont dans `public/css/ambiances.css` |
| `config/synonymes.json` | Les synonymes de la recherche |
| `config/mentions.json` | Le responsable du site, le contact et l'hébergeur, affichés sur la page « Mentions légales » |
| `data/dossiers-drive.json` | Les dossiers Google Drive liés aux thèmes (hors de Git) |
| `data/apercus/` | Les images réduites du carrousel et les aperçus des PDF et des liens (hors de Git). Pour les mettre à jour : `pixi run -e apercus apercus` |

## Réglages au démarrage

| Variable | Sur l'ordinateur | En ligne |
|---|---|---|
| `NODE_ENV` | vide | `production` |
| `HOST` | vide : toutes les adresses | `127.0.0.1` |
| `PORT` | `3000` | `3000` |
| `TRUST_PROXY` | vide | `1` |
| `DATA_DIR` | `data/` | `data/` |
| `ADMIN_PASSWORD` | vide : mot de passe généré | vide |

## Limites du site

| Réglage | Valeur | Où |
|---|---|---|
| Image envoyée | 5 Mo | `middleware/fichiers.js` |
| Son ou PDF envoyé | 20 Mo | `middleware/fichiers.js` |
| Connexions et inscriptions | 30 essais par 15 minutes et par adresse IP | `middleware/limites.js` |
| Publications d'un membre | 60 par heure | `middleware/limites.js` |
| Place gardée libre sur le disque | 2 Go | `middleware/limites.js` |
| Durée d'une connexion | 30 jours | `models/User.js` |
| Mot de passe d'un nouveau compte | 8 caractères au moins | `controllers/authController.js` |
| Fichiers gardés par le navigateur | 30 jours | `app.js` |

## Carte

| Réglage | Valeur | Où |
|---|---|---|
| Thème important | 80 contenus et plus | `seuils` dans `config/hierarchie.json` |
| Thème moyen | 20 contenus et plus | `seuils` dans `config/hierarchie.json` |
| Petit thème, montré au survol | moins de 20 contenus | déduit des seuils |
| Thèmes discrets, qui grandissent au survol | 23 thèmes | `discrets` dans `config/hierarchie.json` |
| Époques d'une frise chronologique | 11 pour « fictions historique » | `frises` dans `config/hierarchie.json` |
| Taille d'un thème discret au repos | un tiers environ, 8 pixels au moins | `DISCRET` dans `public/js/carte.js` |
| Images dans le carrousel d'une fiche | 12 | `IMAGES_FICHE` dans `controllers/themeController.js` |
| Zoom qui montre les œuvres et les petits thèmes | 0,42 | `SEUIL_DETAIL` dans `public/js/carte.js` |
| Hauteur maximale d'un nom à l'écran | 84 pixels | `NOM_MAX` dans `public/js/noeuds.js` |
| Images par seconde sur téléphone | 30 au plus | `public/js/carte.js` |

## Serveur en ligne

Installé par `deploiement/installer.sh` : voir [mise-en-ligne.md](mise-en-ligne.md).

| Élément | Où, sur le serveur |
|---|---|
| Site | `~/artemotion` |
| Base, médias et sauvegardes | `~/artemotion/data/` |
| Démarrage automatique | `/etc/systemd/system/artemotion.service` |
| Adresse et HTTPS (Caddy) | `/etc/caddy/Caddyfile` |
| Mot de passe à l'entrée et liens d'invitation | `/etc/caddy/artemotion-acces` |
| Page d'accueil du lien d'invitation | `/var/www/artemotion-invitation/` |
| Ports ouverts | 22 (SSH), 80 et 443 (site) |

Un lien d'invitation pose un cookie valable 90 jours, qui évite le mot de passe à l'entrée. Ces liens sont ajoutés à la main dans `artemotion-acces` ; relancer le script d'installation sans option les conserve.

En ligne, les images sont des copies légères : WebP, 1600 pixels au plus, qualité 76, sans données cachées. Les originaux sont dans `data/medias` sur l'ordinateur.

## Versions

| Outil | Version |
|---|---|
| Node.js | 24, fixée par `pixi.lock` |
| Base de données | SQLite, schéma version 11 |
| Modules | `package.json` et `package-lock.json` |

## Commandes

| Commande | Effet |
|---|---|
| `pixi run install` | installe les modules |
| `pixi run start` | démarre le site |
| `pixi run test` | lance les tests |
| `pixi run sauvegarde` | sauvegarde la base et les réglages |
| `pixi run admin pseudo` | crée un administrateur, ou promeut un compte |
