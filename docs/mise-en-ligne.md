# Mettre le site en ligne

Le site et sa base de données vont ensemble sur un seul serveur, un VPS (un petit ordinateur loué, toujours allumé). La base est un simple fichier : l'offre « base de données » de l'hébergeur ne sert à rien ici.

Exemple décrit : un VPS OVH avec Ubuntu 26.04. Avec Debian 13, le compte s'appelle normalement `debian` au lieu de `ubuntu`. Remplacez partout `ADRESSE_IP` et `votredomaine.fr` par les vôtres.

## 1. Commander

Un VPS avec au moins 40 Go de disque, et un nom de domaine. L'hébergeur envoie par e-mail l'adresse IP et un lien vers le mot de passe.

## 2. Relier le domaine au serveur

Dans l'espace client OVH, zone DNS du domaine : un enregistrement de type `A`, sous-domaine `@`, cible `ADRESSE_IP`. Supprimez une éventuelle ligne `AAAA` pour ce même nom. Le changement peut prendre 24 heures.

## 3. Se connecter

Dans un terminal, sur votre ordinateur :

```sh
ssh ubuntu@ADRESSE_IP
```

À la première connexion, le serveur demande un nouveau mot de passe puis se déconnecte. Reconnectez-vous.

## 4. Préparer le serveur

Sur le serveur :

```sh
git clone https://github.com/AminaLagoun/artemotion.git
cd artemotion
bash deploiement/installer.sh votredomaine.fr
```

Tant que le projet n'est pas réuni dans `main`, ajoutez `-b feature/mise-en-ligne` après `git clone`. Le script s'arrête en disant que la base n'est pas encore là : c'est normal.

## 5. Envoyer la base et les médias

Dans un autre terminal, sur votre ordinateur, dans le dossier du projet :

```sh
pixi run sauvegarde
scp data/sauvegardes/DATE/artemotion.db data/dossiers-drive.json ubuntu@ADRESSE_IP:artemotion/data/
scp -r data/medias data/uploads ubuntu@ADRESSE_IP:artemotion/data/
```

`DATE` est le nom du dossier affiché par la première commande. Les médias pèsent plus de 8 Go : gardez l'ordinateur allumé.

## 6. Démarrer le site

Sur le serveur, dans le dossier `artemotion` :

```sh
bash deploiement/installer.sh votredomaine.fr
```

Choisissez le mot de passe demandé à l'entrée du site. Ouvrez ensuite `https://votredomaine.fr` : l'identifiant est `artemotion`. Connectez-vous avec votre compte habituel.

## 7. Ouvrir à tout le monde

Avant :

- retirez les contenus protégés par le droit d'auteur que vous n'avez pas le droit de publier, et les contenus personnels ;
- vérifiez que les dossiers Google Drive liés peuvent être vus par tous ;
- remplissez `editeur` et `contact` dans `config/mentions.json` (ces informations seront publiques), et envoyez ce changement sur GitHub ;
- donnez un mot de passe solide à chaque administrateur.

Puis, sur le serveur :

```sh
git pull
bash deploiement/installer.sh votredomaine.fr --public
```

Pour remettre le mot de passe à l'entrée, relancez la même commande sans `--public`.

## Mettre à jour le site

```sh
git pull
bash deploiement/installer.sh votredomaine.fr --public
```

Gardez `--public` seulement si le site est déjà ouvert à tous. La base est sauvegardée avant chaque mise à jour, dans `data/sauvegardes/`.

Une fois en ligne, travaillez sur le site en ligne. **Ne renvoyez pas la base de votre ordinateur** : elle effacerait ce que les membres ont ajouté.

## Entretenir

| Besoin | Commande sur le serveur |
|---|---|
| Voir si le site tourne | `systemctl status artemotion` |
| Voir les erreurs | `journalctl -u artemotion -n 50` |
| Redémarrer le site | `sudo systemctl restart artemotion` |
| Sauvegarder | `pixi run sauvegarde` |
| Mettre à jour le système, une fois par mois | `sudo apt update && sudo apt full-upgrade -y`, puis `sudo reboot` |

Pour rapatrier les sauvegardes et les médias, depuis votre ordinateur, dans un dossier vide :

```sh
scp -r ubuntu@ADRESSE_IP:artemotion/data/sauvegardes .
scp -r ubuntu@ADRESSE_IP:artemotion/data/medias .
```
