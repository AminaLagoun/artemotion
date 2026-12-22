# Reste à faire

## Écarts avec la demande d'origine

| Demande | État |
|---|---|
| Naviguer entre les thèmes, voir les vidéos et les images, lire les textes | fait |
| Un administrateur crée et supprime un thème | fait |
| **Un administrateur modifie un thème** | **à faire** : ni le nom, ni la couleur, ni la catégorie ne sont modifiables sur le site |
| Un utilisateur ajoute une œuvre et commente | fait |
| Un utilisateur modifie son commentaire | fait |
| Une œuvre a un auteur, une date et un support | fait |
| Une œuvre a un thème | élargi : une œuvre peut avoir plusieurs thèmes |

## Limites connues

- **Carte dense** : avec 148 thèmes, les noms sont petits en vue d'ensemble et la barre de filtres est très longue.
- **Thèmes isolés** : une centaine de thèmes n'ont aucune œuvre, donc aucun lien sur la carte.
- **Médias non modifiables** : on ne peut ni ajouter, ni corriger, ni supprimer un média depuis le site.
- **Œuvres sans image** : une œuvre ne peut pas être reliée à un média.
- **Images lourdes** : les originaux sont affichés sans version réduite ; certains dépassent 5 Mo.
- **Pas de recherche** ni de pagination.
- **Modération** : un administrateur ne peut pas supprimer le commentaire d'un membre, sauf en supprimant son compte.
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

- Un administrateur doit-il pouvoir supprimer les commentaires des membres ?
- Les membres doivent-ils pouvoir ajouter des médias à un thème ?
- Notion reste-t-il la source des contenus, ou le site prend-il le relais ? Aujourd'hui, un import peut faire revenir ce qui a été supprimé sur le site.
