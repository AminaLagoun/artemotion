# Spécifications fonctionnelles

## Objectif

Artemotion rassemble des images, vidéos, sons, textes, PDF et liens sur la représentation du corps et des émotions dans les arts. Le visiteur navigue de thème en thème, regarde, écoute et lit. Les membres enrichissent le site.

## Vocabulaire

| Terme | Définition |
|---|---|
| **Thème** | Un sujet : « visage », « mélancolie », « western ». Il a un nom unique, une couleur et une catégorie facultative (corps, emotions, arts, histoire…). |
| **Œuvre** | Une fiche : titre, auteur, date, support, édition facultative. Elle est reliée à un ou plusieurs thèmes. |
| **Média** | Une image, une vidéo, un son, un document, un texte ou un lien rattaché à un seul thème. Il vient de Notion ou d'un membre. |
| **Post** | Une publication libre d'un membre : texte, lien ou image. |
| **Commentaire** | Un texte sous une œuvre, un thème ou un post, ou posé librement sur la carte. |
| **Trait** | Un lien tracé à la main entre deux éléments de la carte. Il peut porter un texte, un lien ou une image. |

Une œuvre et un média sont distincts : l'œuvre est une fiche de catalogue, qui peut porter un lien, un texte (10 000 caractères), une image (5 Mo) et un PDF (20 Mo), tous facultatifs ; le média est un contenu à voir ou à écouter.

## Rôles et droits

| Action | Visiteur | Membre | Administrateur |
|---|---|---|---|
| Voir la carte, les thèmes, les médias, les œuvres, les posts | oui | oui | oui |
| Ajouter une œuvre, un post, un commentaire | | oui | oui |
| Modifier ou supprimer une œuvre | | les siennes | toutes |
| Modifier un post | | les siens | les siens |
| Supprimer un post | | les siens | tous |
| Modifier un commentaire | | les siens | les siens |
| Supprimer un commentaire | | les siens | tous |
| Ajouter un média à un thème | | oui | oui |
| Supprimer un média | | les siens | tous |
| Déplacer une œuvre sur la carte | | les siennes | toutes |
| Déplacer un post ou un commentaire | | les siens | les siens |
| Déplacer un thème | | pour lui seul | pour tout le monde |
| Tracer un trait entre deux thèmes | | pour lui seul | pour tout le monde |
| Tracer un autre trait | | oui | oui |
| Supprimer un trait | | les siens | tous |
| Créer ou supprimer un thème | | | oui |
| Supprimer un compte | | | oui, sauf le sien |
| Voir l'e-mail et le téléphone d'un compte | | les siens | tous |
| Modifier l'e-mail et le téléphone d'un compte | | les siens | les siens |

Les œuvres importées de Notion n'appartiennent à aucun membre : seul un administrateur peut les modifier.

## Pages

### Carte (`/`)

- Affiche les thèmes, œuvres, posts et commentaires, reliés par des traits. Chaque œuvre est reliée à tous ses thèmes.
- Les thèmes sont hiérarchisés par la taille de leur nom :

| Niveau | Règle | Affichage |
|---|---|---|
| Émotion | huit émotions choisies | très grand, couleur propre |
| Important | 80 contenus ou plus (médias et œuvres) | grand |
| Moyen | de 20 à 79 contenus | plus petit |
| Petit | moins de 20 contenus | caché ; visible au survol du thème dont il dépend, ou en zoomant |

- Vingt-trois thèmes sont **discrets** (mode, cinéma, politique…) : toujours visibles, mais écrits en petit. Ils grandissent quand on les survole, quand on survole un thème relié, ou quand on les coche dans les filtres. Un thème discret sur lequel on a cliqué reste grand, et un petit thème caché reste visible, jusqu'à la déconnexion ou la fermeture de l'onglet, et pour cette personne seulement. La déconnexion décoche aussi les filtres. Leur liste est `discrets`, dans `config/hierarchie.json`.
- Un **corps dessiné au trait** occupe le centre. Les thèmes du corps et des sens y sont écrits à leur place (visage dans la tête, sein sur la poitrine…). Les autres thèmes sont autour.
- Le panneau d'un thème montre un **carrousel** de ses 12 premières images, en version réduite et légère. Cliquer sur une image ouvre la page du thème, à cette image ; la dernière case mène à toutes les images.
- Le panneau d'un thème propose d'**ouvrir son dossier Google Drive**, s'il en a un. Le contenu du dossier n'est pas copié sur le site.
- Des traits fins montrent les relations entre thèmes. Survoler un thème met en valeur ses relations et ses petits thèmes, et estompe le reste.
- **Ouvrir un thème** range ses œuvres autour de lui, en lignes, et écarte les autres éléments pour leur faire de la place. Tout revient en place quand on ferme la fiche : rien n'est enregistré. Un élément écarté ne peut pas être déplacé.
- **Survoler « fictions historique »**, en vue d'ensemble, montre sa frise chronologique en petit, près de son nom.
- **Ouvrir « fictions historique »** montre une **frise chronologique** au centre de l'écran : ses petits thèmes, de l'Antiquité au 19e siècle, le long d'une ligne du temps. Cliquer sur une époque ouvre sa fiche sans défaire la frise. Les époques et leur ordre sont dans `frises`, dans `config/hierarchie.json` ; un thème sans époque se place au bout, sous « sans date ».
- Les œuvres apparaissent en zoomant, en ouvrant un thème ou en utilisant les filtres.
- Le niveau et le parent d'un thème peuvent être imposés dans `config/hierarchie.json`. Par exemple, les siècles et styles historiques dépendent de « fictions historique ».
- Sous 30 thèmes, aucun n'est caché. Un petit thème sans parent reste visible.
- On déplace la carte à la souris ou au doigt, on zoome à la molette, en pinçant ou avec les boutons. « Tout voir » recadre l'ensemble.
- Des filtres par thème masquent les œuvres des autres thèmes ; les thèmes non choisis restent visibles, estompés. Le choix est gardé pendant la session du navigateur.
- Un clic sur un thème rapproche de lui ses œuvres, les thèmes reliés et ses sous-thèmes ; les autres thèmes s'écartent. Tout reprend sa place quand on ferme la fiche. Rien n'est enregistré.
- Un clic sur un élément ouvre son détail dans un panneau. Celui d'un thème mène à sa page de médias.
- Les médias n'apparaissent pas sur la carte : leur nombre la rendrait illisible.

Les thèmes déplacés et les traits entre thèmes d'un membre sont gardés avec son compte : il les retrouve à chaque connexion et lui seul les voit, même un administrateur ne les voit pas. « Remettre les thèmes en place » lui rend les places communes. Si un membre devient administrateur, ses traits entre thèmes deviennent visibles par tous.

Traits possibles : thème–thème, post–thème, commentaire–thème, commentaire–œuvre. On ne peut relier que ses propres posts et commentaires.

### Thèmes (`/themes`)

Liste de tous les thèmes, groupés par catégorie, avec le nombre de médias et d'œuvres. Les thèmes sans catégorie sont sous « Autres thèmes ».

### Page d'un thème (`/themes/:id`)

Un sommaire, puis les œuvres et les médias par sections. Les sections vides sont masquées.

| Section | Affichage |
|---|---|
| Images | Galerie ; un clic ouvre l'image entière |
| Vidéos | Lecteur YouTube ou Vimeo intégré, ou lecteur du navigateur pour un fichier |
| Sons | Lecteur audio |
| Textes | Texte affiché dans la page |
| Documents | Les PDF s'ouvrent dans un onglet ; les autres formats se téléchargent |
| Liens | Ouverture dans un nouvel onglet |

Un membre peut y ajouter une image, un texte, un lien, une vidéo ou un son. Ses ajouts s'affichent après ceux de Notion, avec son pseudo. Les commentaires du thème sont en bas de la page, et dans son panneau sur la carte.

### Œuvres, posts, commentaires

- La **recherche** (🔍, barre du haut, `/recherche`) porte sur les thèmes, œuvres, textes, liens, vidéos, sons, images, documents, posts, commentaires et traits. Elle ignore majuscules, accents et pluriels simples, et cherche aussi les synonymes, même si on tape le début d'un mot (cinq lettres) ou une terminaison proche (« effrayante » pour « effrayant »). Des familles de mots vont du général au précis : « mammifère » trouve aussi « chat » ; « chat » trouve aussi « mammifère » (classé après), mais pas « baleine ». La page indique les mots proches utilisés (25 au plus). Tous les mots demandés doivent être présents. Le contenu des fichiers (PDF, sons, vidéos) n'est pas lu : un média sans titre se trouve par le nom de son thème.
- Une œuvre est liée à **au moins un thème** : le formulaire refuse l'envoi sinon.
- L'image d'une œuvre est réduite dans le navigateur avant l'envoi : 1 600 pixels au plus, en WebP. Les GIF ne sont pas compressés, pour garder leur animation.
- `/oeuvres` et `/posts` listent les éléments ; chacun a sa page de détail avec ses commentaires.
- `/comments` montre à un membre ses propres commentaires.

### Administration et gestion (`/admin`, bouton « ⚙️ Gestion » à côté de la recherche)

Réservé aux administrateurs. Chaque section liste ses éléments, avec un filtre et 50 lignes par page.

| Section | Actions |
|---|---|
| Thèmes | créer, modifier (nom, catégorie, couleur), supprimer |
| Œuvres | modifier, supprimer |
| Liens et vidéos | modifier (titre, adresse, texte), supprimer |
| Traits | supprimer ; un trait automatique supprimé peut être rétabli |
| Commentaires, posts | supprimer |
| Utilisateurs | supprimer, sauf son propre compte |

- Un thème renommé garde sa place dans la hiérarchie, et l'import Notion le retrouve par son nom d'origine.
- Un nouvel import Notion rétablit les liens importés de Notion qui ont été modifiés ou supprimés sur le site.

### Visites (`/admin/visites`)

Compteur de clics, réservé aux administrateurs : totaux (aujourd'hui, 7 jours, 30 jours, depuis le début), pages les plus ouvertes et clics de chaque jour. Un clic est une page ou une fiche de la carte ouverte. Les clics des administrateurs connectés et des programmes automatiques ne comptent pas. Rien n'est enregistré sur les personnes, donc le nombre de visiteurs différents reste inconnu.

### Images décrites (`/admin/images`)

Copies d'images venues de Google Drive, réservées aux administrateurs et à part des médias du site. Chaque image a un sujet, des symboles, une émotion, un mouvement artistique et des couleurs. On peut chercher des mots (mêmes règles que la barre 🔍 : majuscules, accents, synonymes et familles de mots), choisir un dossier, corriger une description, et télécharger l'image avec son titre. Une information incertaine porte la mention « à préciser » ou « à vérifier ». Une personne n'est nommée que si son nom est écrit sur l'image ou dans le nom du fichier.

`npm run images-decrites` copie les images listées dans `data/images-decrites.json` (hors de Git). Une description corrigée à la main n'est jamais remplacée.

## Règles de saisie

| Élément | Règles |
|---|---|
| Compte | Pseudo unique de 3 à 24 caractères (lettres, chiffres, `-`, `_`) ; mot de passe d'au moins 8 caractères ; e-mail et téléphone facultatifs, jamais publics |
| Thème | Nom unique, 24 caractères au plus, enregistré en minuscules |
| Œuvre | Titre, auteur, date, support et au moins un thème obligatoires ; la date est un texte libre (« 1950-1985 ») |
| Post | Titre obligatoire ; texte de 2 000 caractères au plus |
| Lien | Adresse complète en `http://` ou `https://` |
| Image envoyée | PNG, JPEG, GIF ou WebP, 5 Mo au plus |
| Média : texte | 10 000 caractères au plus |
| Média : vidéo | Adresse YouTube ou Vimeo |
| Média : son | MP3, M4A, WAV ou OGG, 20 Mo au plus |
| Commentaire | Obligatoirement non vide, 1 000 caractères au plus |

Supports : Livre, BD, Peinture, Film, Série, Théâtre, Musique, Danse, Photographie, Jeu vidéo, Autre.

## Suppressions

Toute suppression demande une confirmation et est définitive.

| On supprime… | Disparaissent aussi | Restent |
|---|---|---|
| un thème | ses médias et leurs fichiers, ses commentaires, ses traits | ses œuvres |
| une œuvre | ses commentaires, ses traits | ses thèmes |
| un post | son image, ses commentaires, ses traits | |
| un compte | ses posts, médias, commentaires et traits | ses œuvres, qui restent au catalogue |

## Aide pas à pas

Un petit onglet « Besoin d'aide ? », en bas à droite de chaque page, ouvre `/aide`. Cette page s'adresse aux personnes en situation d'illectronisme (peu à l'aise avec le numérique). Elle explique une action par étape : les gestes de base, ouvrir un thème, voir les médias, créer un compte, ajouter une source, commenter, publier un post et résoudre un problème.

Le texte est dans `views/aide.html`. Si le nom d'un bouton du site change, il faut le changer aussi dans cette page.
