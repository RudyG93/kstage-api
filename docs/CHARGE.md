# Ce que l'API supporte

Mesuré le 27 décembre 2026 avec `npm run load`, dix secondes par situation, sur une copie de la base d'essai remplie comme la vraie : 360 artistes, 7 500 événements, 4 000 disques. La vraie base n'a jamais servi à ces essais.

L'API était bridée à la puissance de l'offre gratuite de Render : 0,1 processeur et 512 Mo.

| Situation                                               | Demandes/s | Attente médiane | Réponses                    | Lecture type du site |
| ------------------------------------------------------- | ---------- | --------------- | --------------------------- | -------------------- |
| Personne                                                |            |                 |                             | 4,6 ms               |
| 50 visiteurs à la fois, pages courantes                 | 42         | 1,1 s           | toutes justes               | 5,0 ms               |
| Un abuseur sur 50 connexions                            | 131        | 0,2 s           | 60 justes, puis 1 253 refus | 4,5 ms               |
| Attaque : 100 connexions, jamais deux fois la même page | 21         | 2,4 s           | 208 justes, 5 « réessaie »  | 4,4 ms               |

- **Le site ne ralentit pas** : l'API n'a jamais pris plus de trois connexions à la base.
- **Un visiteur seul** attend de 10 à 90 ms, ou 3 ms si la réponse est en mémoire.
- **Au réveil**, l'API démarre en 12 secondes à cette puissance. Render ajoute son propre délai.
- **Mémoire** : 127 Mo au plus haut.
- Sans bride, sur le même ordinateur : 1 800 demandes par seconde au lieu de 42.

Base, API et outil de mesure tournaient sur le même ordinateur, sans réseau entre eux. En ligne, chaque lecture ajoutera un aller-retour jusqu'à la base.

## Ce qui se passe quand…

| Situation                                             | Réponse                                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------- |
| Un visiteur dépasse 60 demandes par minute            | 429, et une minute d'attente. Les autres ne le voient pas                 |
| Il dépasse 2 000 demandes en 24 heures                | 429, jusqu'à ce que les plus anciennes sortent du compte                  |
| Cent personnes demandent la même page au même instant | Une seule lecture de la base                                              |
| La base s'arrête                                      | Les pages déjà lues répondent encore (`X-Cache: STALE`). Les autres : 503 |
| La base gèle                                          | 503 en quelques secondes, jamais d'attente sans fin                       |
| La base revient                                       | L'API repart seule                                                        |

## Ce que ces protections n'arrêtent pas

Une attaque depuis des milliers d'adresses, pendant des heures, userait les 5 Go de trafic mensuel de Render. L'API serait alors coupée jusqu'au mois suivant. Pas de facture, puisqu'il n'y a pas de carte bancaire, et aucun effet sur KStage.
