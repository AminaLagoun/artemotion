# Reste à faire

## Écarts avec la demande d'origine

| Demande | État |
|---|---|
| Naviguer entre les thèmes, voir les vidéos et les images, lire les textes | fait |
| Un administrateur crée et supprime un thème | fait |
| **Un administrateur modifie un thème** | **à faire** : ni le nom, ni la couleur, ni la catégorie ne sont modifiables sur le site |
| Un utilisateur ajoute une œuvre | fait |
| Un utilisateur commente une œuvre ou un thème | fait |
| Un utilisateur modifie son commentaire | fait |
| Un utilisateur supprime son commentaire, un administrateur les supprime tous | fait |
| Un membre ajoute une image, un texte, un lien, une vidéo ou un son à un thème | fait |
| Une œuvre a un auteur, une date et un support | fait |
| Une œuvre a un thème | élargi : une œuvre peut avoir plusieurs thèmes |

## Écarts avec les consignes

Comparaison avec [consignes.md](consignes.md).

| Consigne | État |
|---|---|
| Classer les contenus par discipline (théâtre, littérature, science…) | à faire : le site ne connaît que le thème, sa catégorie et le support |
| Garder auteur, source, discipline et droits d'utilisation de chaque contenu | à faire : un média n'a que son titre, son type et son thème ; une œuvre n'a ni source, ni discipline, ni droits |
| Signaler les contenus peut-être protégés | à faire : aucun contenu n'est marqué |
| Vérifier qu'un contenu Notion peut être public avant de le publier | à faire avant toute mise en ligne |
| Versionner `pixi.lock` | à faire : le fichier n'existe pas encore |
| Expliquer dans le README comment ajouter un contenu | à faire |

## Limites connues

- **Carte dense** : avec 148 thèmes, les noms sont petits en vue d'ensemble et la barre de filtres est très longue.
- **Thèmes isolés** : une centaine de thèmes n'ont aucune œuvre, donc aucun lien sur la carte.
- **Médias non modifiables** : on peut ajouter ou supprimer un média, pas le corriger.
- **Œuvres sans image** : une œuvre ne peut pas être reliée à un média.
- **Images lourdes** : les originaux sont affichés sans version réduite ; certains dépassent 5 Mo.
- **Pas de recherche** ni de pagination.
- **Compte** : pas de changement ni de récupération de mot de passe.
- **Qualité des données** : fautes et noms sans accents repris de Notion, photos à l'envers, textes parasites (« Add to favorites »), œuvres au support « Autre » ou à la date inconnue.

## Avant une mise en ligne publique

1. **Droits d'auteur** : trier les films, musiques, photos, extraits de livres et PDF protégés.
2. **Images réduites** pour la galerie.
3. **Hébergement** avec au moins 10 Go de disque, HTTPS (`TRUST_PROXY=1`) et sauvegarde régulière de `data/`.
4. **Compte administrateur** : à créer avec `npm run admin -- <pseudo>`.
5. **Données personnelles** : informer les membres (compte, cookie de session, lecteurs YouTube et Vimeo).

## Prochaine étape proposée

Regrouper les thèmes de la carte par catégorie et filtrer par catégorie, pour la rendre lisible.

## Décisions à prendre

- Notion reste-t-il la source des contenus, ou le site prend-il le relais ? Aujourd'hui, un import peut faire revenir ce qui a été supprimé sur le site.
