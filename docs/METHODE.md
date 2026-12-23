# Méthode

Ce que dit la recherche, et ce que l'app en fait.

## Combien de mots viser

- Pour suivre l'oral courant, connaître 95 % des mots entendus suffit souvent, soit 2 000 à 3 000 familles de mots ([van Zeeland et Schmitt, cités dans Schmitt, Cobb et al.](https://www.lextutor.ca/cover/papers/schmitt_cobb_etal_2015.pdf)). Pour 98 %, il en faut 6 000 à 7 000 ([Nation, 2006](https://www.wgtn.ac.nz/__data/assets/pdf_file/0018/1626120/2006-How-large-a-vocab.pdf)).
- **Dans l'app** : 4 840 entrées, et un cap visible à 3 000 mots solides. Un mot est « solide » quand la mémoire le retient au moins trois semaines.
- **Limite** : une entrée n'est pas une famille de mots. Le cap est un repère, pas une mesure exacte. Et 4 840 entrées ne suffisent pas pour un niveau C2 : au-delà, il faut lire, écouter et ajouter ses propres mots.

## Équilibrer quatre activités

Paul Nation recommande de partager le temps entre comprendre, s'exprimer, étudier la langue et gagner en fluidité ([The four strands](https://openaccess.wgtn.ac.nz/articles/journal_contribution/The_four_strands_of_a_language_course/12560387)).

**Dans l'app** : le temps passé sur chacune est mesuré, et la séance suivante propose le module qui manque le plus. Le sprint de 45 secondes ne porte que sur des mots déjà connus, comme le veut le travail de fluidité.

## Revoir juste avant d'oublier

Une méta-analyse de 48 expériences (3 411 apprenants) trouve un effet moyen à fort de l'espacement des révisions ([Kim et Webb, 2022](https://ir.lib.uwo.ca/etd/8600/)).

**Dans l'app** : chaque mot suit l'algorithme [FSRS-6](https://expertium.github.io/Algorithm.html), qui estime la solidité du souvenir et programme la révision quand il reste 90 % de chances de s'en souvenir. Les calculs sont comparés à l'implémentation de référence dans les tests.

## Apprendre un mot nouveau

1. **On devine avant d'apprendre.** Se tromper puis voir la réponse aide à la retenir, et cela évite de réexpliquer un mot connu.
2. **On le découvre** avec sa voix et une phrase.
3. **On le retrouve** deux fois dans la même séance, à l'oreille puis dans la phrase.
4. **Au fil des jours, l'effort monte** : reconnaître, compléter, écrire, dire.

Les mots transparents (*favorable*, *patiently*) sont exclus du test de niveau, car un francophone les devine, et passent après les autres dans les séances.

## Rester au bon niveau

| Quand | Quoi |
|---|---|
| Au départ | 24 questions adaptatives ; chaque réponse choisit la difficulté de la suivante |
| À chaque réponse | Petite correction du niveau, compétence par compétence |
| À chaque séance | Rythme des nouveautés réglé pour retenir 85 à 92 % des mots |
| Chaque semaine ou toutes les 10 séances | Bilan : mots appris encore sus, puis questions jamais vues. Le niveau est corrigé, à la hausse ou à la baisse, avec une explication |
| Quand on veut | Bilan de conversation avec Claude, qui renvoie un code d'ajustement (niveau, leçons, thèmes, mots). Les corrections sont limitées à une demi-marche |

Dans une simulation de 60 jours, le niveau estimé par le test de départ reste proche du niveau réel de l'élève simulé. C'est une vérification du calcul, pas une preuve d'efficacité sur de vraies personnes. Les niveaux A1 à C2 affichés sont des estimations, pas une certification.

## Sans en faire un jeu

Pas de vies, de points ni de classement. Ce qui motive : une séance finie en temps voulu, une ligne de métro à parcourir, des mots qui passent de fragiles à solides, et un niveau mesuré qui bouge. Manquer un jour n'enlève rien.

## Ce que l'app ne fait pas

- Elle ne note pas finement la prononciation. Là où la reconnaissance vocale existe, elle vérifie que les mots sont compris. Sur iPhone, elle est [peu fiable dans une app de l'écran d'accueil](https://bugs.webkit.org/show_bug.cgi?id=321436) : on s'enregistre et on se compare au modèle.
- Le mode écouteurs fait produire avant d'entendre : le français, un silence, puis l'anglais. Chaque phrase revient quelques minutes plus tard dans la même séance. À la fin, la personne signale ce qu'elle n'a pas su dire ; seules les phrases à revoir et les mots nouveaux changent la planification.
- Dans « Parler », les corrections viennent de Claude : au plus trois par message, les plus utiles d'abord, pour ne pas couper l'envie de parler. Chaque phrase corrigée revient après un demi-jour, puis 3, 8 et 21 jours.
- Elle ne remplace pas la conversation. C'est le rôle des échanges avec Claude, et surtout des vraies personnes.
