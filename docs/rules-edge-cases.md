# Règles appliquées et cas limites

Ce document recense les choix de règles du moteur (`packages/engine`) là où la consigne laissait
une ambiguïté, ou quand plusieurs variantes se combinent. Chaque point est couvert par un test
unitaire (fichier indiqué entre parenthèses).

## Règles de base

| Situation                         | Choix appliqué                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ordre des valeurs                 | 2 < 3 < 4 < 5 < 6 < 8 < 9 < 10 < V < D < R < A < 7, couleurs ignorées (`ordering.test.ts`).                                                                                                                                                                                                                                 |
| Premier joueur, 1re manche        | Détenteur de la Dame de cœur ; avec plusieurs jeux, tirage au sort parmi les détenteurs. Il ouvre avec la combinaison de son choix (`game.test.ts`).                                                                                                                                                                        |
| Places                            | Tirées au sort au lancement de la partie, conservées pour toutes les manches. Le sens horaire suit l'ordre des places.                                                                                                                                                                                                      |
| Distribution                      | Toutes les cartes, une à une, en partant d'un joueur tiré au sort : les cartes en trop tombent au hasard (`deal.test.ts`).                                                                                                                                                                                                  |
| Le joueur qui ouvre un pli        | **Ne peut pas passer** : il doit poser une combinaison.                                                                                                                                                                                                                                                                     |
| « Ou rien »                       | Déclenché quand on pose la même valeur que la combinaison précédente (groupes uniquement) ; dure jusqu'à la fin du pli.                                                                                                                                                                                                     |
| Fin de pli                        | Quand tous les autres joueurs encore en jeu ont passé depuis la dernière pose, ou immédiatement sur une combinaison contenant la carte la plus forte du moment.                                                                                                                                                             |
| Joueur sorti qui devait commencer | Le suivant encore en jeu à sa gauche commence (`round.test.ts`).                                                                                                                                                                                                                                                            |
| Échange                           | Le serveur prend les meilleures cartes du Trou du cul (2) et du Vice-Trou du cul (1) dès la distribution ; Président et Vice-Président rendent ensuite des cartes de leur choix, y compris celles qu'ils viennent de recevoir. La manche commence par le Trou du cul une fois tous les échanges faits (`exchange.test.ts`). |
| Nombre de jeux                    | Automatique selon les joueurs (1 / 2 / 3), ou forcé par l'hôte de 1 à 4.                                                                                                                                                                                                                                                    |

## Délai de jeu

- Réglable par l'hôte : 15 s par défaut, de 5 à 120 s, ou désactivé.
- Délai dépassé : le joueur passe automatiquement (« passe (temps écoulé) » dans l'historique).
- **Ouvreur** dont le délai expire : le serveur pose sa carte la plus faible, puisqu'il ne peut pas passer.
- **Échange** : le délai est doublé ; s'il expire, le donneur rend ses cartes les plus faibles.
- **Délai désactivé** : un joueur _déconnecté_ dont c'est le tour est quand même joué
  automatiquement au bout de 15 s, pour ne pas bloquer la table.
- Fin de manche : la suivante démarre automatiquement après 30 s, ou plus tôt sur clic de l'hôte.

## Variantes et combinaisons de variantes

Les choix ci-dessous suivent l'usage le plus courant.

1. **Révolution** : déclenchée par un carré _exact_ (4 cartes). 5 cartes identiques ou plus
   (possible avec plusieurs jeux) ne déclenchent rien. Le carré suivant rétablit l'ordre.
   La révolution prend fin avec la manche.
2. **Révolution + carré coupe tout** : le carré fait les deux à la fois, il coupe le pli et
   inverse l'ordre.
3. **Effets évalués avant l'inversion** : la fin de pli et l'interdiction de finir s'évaluent
   avec l'ordre en vigueur _avant_ la révolution déclenchée par le coup. Un carré de 7 en ordre
   normal termine donc le pli (puis inverse l'ordre), et finir sur un carré de 7 en ordre normal
   est pénalisé.
4. **Carré coupe tout** : un carré exact se pose sur n'importe quelle combinaison (groupe de
   toute taille, suite), **même sous « ou rien »**, et termine le pli. Posé en ouverture, il
   termine aussi le pli : son poseur rejoue.
5. **Suites** : au moins 3 valeurs consécutives dans l'ordre du jeu, une carte par valeur
   (5-6-8 et R-A-7 sont valides, 6-7-8 non). On ne pose une suite que sur une suite de même
   longueur dont la plus haute carte est strictement plus faible : la règle « ou rien » ne
   s'applique pas aux suites. En révolution, la plus haute carte s'évalue dans l'ordre inversé.
   Une suite qui contient la carte la plus forte du moment termine le pli (rien ne peut la
   battre, hors carré coupe tout).
6. **Interdit de finir** : la carte la plus forte du moment est le 7, ou le 2 en révolution.
   Le joueur sort immédiatement de la manche et prend la dernière place ; s'il y en a
   plusieurs, le dernier à avoir fini ainsi est le plus mal classé. Le dernier joueur à garder
   des cartes est classé juste au-dessus des joueurs pénalisés.
7. **Jokers** : retirés du périmètre à la demande du commanditaire.

## Côté serveur

- Un joueur qui quitte une partie en cours garde sa place (déconnecté) ; il est retiré au
  retour au salon s'il n'est pas revenu.
- **Reprise de place par pseudo** : rejoindre le salon avec le pseudo d'un joueur
  _déconnecté_ (casse ignorée) rend sa place, sa main et son titre, depuis n'importe quel
  appareil, en partie comme au salon d'attente. Un nouveau jeton est remis et l'ancien
  est invalidé. Si ce joueur est encore connecté, la demande est refusée. Faute de comptes, le
  pseudo fait foi : quelqu'un qui connaît le code du salon et le pseudo d'un joueur
  déconnecté peut prendre sa place (compromis accepté pour un jeu entre amis).
- En salon d'attente, un joueur déconnecté depuis plus de 60 s est retiré ; si c'était l'hôte,
  le rôle passe au joueur arrivé juste après.
- Un salon dont tous les joueurs sont déconnectés depuis 10 minutes est supprimé.
- **Arrêt de la partie par l'hôte** (bouton « Mettre fin à la partie », avec confirmation dans
  la page) : la manche en cours est abandonnée, sans classement. Si au moins une manche est
  terminée, tout le monde voit le récapitulatif des manches jouées (« Partie arrêtée par l'hôte
  après N manches »), puis l'hôte ramène tout le monde au salon. Sinon, retour direct au salon.
- Aucune persistance : un redémarrage du serveur efface les parties en cours (choix validé).
