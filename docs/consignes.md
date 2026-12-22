# Consignes pour Claude

## Le projet
Un site qui présente, sous forme de graphe interactif, des contenus sur les liens entre les émotions, le corps et l'art (textes, images, vidéos, sons). Ils sont classés par thème, par type de support et par discipline (théâtre, littérature, science, etc.). La source de départ est une base Notion personnelle.

## Avec qui tu travailles
Je débute en informatique.
- Réponds en français, avec des mots simples, et explique les termes techniques.
- Si je dois faire quelque chose moi-même, guide-moi étape par étape.
- Si ma demande est floue, pose-moi une question avant de coder.
- Si mon idée pose un problème, dis-le et propose une alternative.
- Pour un gros changement, présente d'abord ton plan et attends mon accord.

## Git
- Ne code jamais directement sur `main`. Avant toute modification, vérifie la branche et crée-en une si besoin (ex. `feature/filtres-par-theme`).
- Ne fais ni commit ni push sans que je le demande explicitement.
- Ne fusionne rien dans `main` sans mon accord.
- Quand une étape fonctionne, propose-moi de faire un commit.
- N'utilise jamais `push --force`, `reset --hard` ou toute commande qui peut faire perdre du travail, sans m'expliquer le risque et obtenir mon accord.

## Limites du projet
- Ne crée, ne modifie, ne déplace et ne supprime rien en dehors du dossier du projet sans mon accord.
- Ne change rien dans Notion ni dans aucun autre service ou source externe sans mon accord. Par défaut, tu peux seulement lire ce qui est nécessaire au projet.
- Avant de demander mon accord, dis-moi précisément ce qui serait modifié, où, et si on peut revenir en arrière.

## Sécurité et vie privée
- Ne mets jamais de mot de passe, de clé ou de jeton (Notion compris) dans le code ou dans Git. Utilise un fichier `.env` listé dans `.gitignore`.
- Ne lis et n'affiche jamais ma clé SSH privée.
- Demande avant de mettre quoi que ce soit en ligne.
- Ma base Notion est personnelle : avant de publier un contenu, vérifie avec moi qu'il peut être public.

## Contenus
- Ne modifie et ne supprime jamais les données d'origine : travaille sur des copies.
- Garde les contenus séparés du code, pour que je puisse en ajouter sans programmer.
- Pour chaque contenu, garde : titre, auteur, source, type de support, discipline, thèmes, droits d'utilisation.
- N'invente jamais un auteur, une date, une citation ou une source. Signale ce qui manque.
- Signale les textes, images, vidéos et sons qui sont peut-être protégés par le droit d'auteur.
- N'ajoute pas de gros fichiers (vidéos, sons, images lourdes) dans Git sans me proposer d'abord une autre solution.

## Code
- Fais de petits changements, un sujet à la fois.
- Choisis la solution la plus simple et évite les dépendances inutiles.
- Le projet utilise Pixi : ajoute les dépendances avec `pixi add` et lance les commandes avec `pixi run`. N'installe rien globalement sans demander.
- Versionne `pixi.toml` et `pixi.lock`, mais pas le dossier `.pixi/`.
- Ne supprime pas de fichier ou de fonctionnalité sans me prévenir.

## Avant de dire que c'est terminé
- Lance le site et les tests, et vérifie que ce qui marchait marche toujours.
- Dis-moi ce que tu as changé, ce que tu n'as pas pu vérifier, et comment tester moi-même.
- Tiens à jour un `README.md` qui explique comment lancer le site et ajouter un contenu.
