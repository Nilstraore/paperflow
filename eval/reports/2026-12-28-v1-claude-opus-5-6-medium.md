# Évaluation du 2026-12-28

## Configuration

| Réglage | Valeur |
| --- | --- |
| Modèle | `claude-opus-5-6` |
| Effort | medium |
| Prompt | v1 |
| Images prétraitées | non |
| Essais au plus par document | 2 |
| Seuil de confiance | faible |
| Tolérance sur les montants | 0,01 |
| Empreinte du jeu de référence | `a3e25ac8b200` |

## Résultats

| Mesure | Valeur |
| --- | --- |
| **Faux positifs dangereux** (validés automatiquement avec une erreur) | 0,0 % (0/40) |
| Documents parfaits | 82,5 % (33/40) |
| Envoyés en revue | 22,5 % (9/40) |
| Coût moyen par document | 0,0191 $ US |
| Durée moyenne par document | 2,9 s |
| Essais par document | 1,00 |
| Documents non lus à cause d’une panne | 0 |

## Exactitude par champ

| Champ | Exactitude |
| --- | --- |
| type | 100,0 % (40/40) |
| fournisseur | 97,5 % (39/40) |
| numero | 89,3 % (25/28) |
| date | 87,5 % (35/40) |
| devise | 95,0 % (38/40) |
| lignes | 85,7 % (24/28) |
| sousTotal | 92,9 % (26/28) |
| taxes | 89,3 % (25/28) |
| total | 97,5 % (39/40) |
| moyenPaiement | 100,0 % (12/12) |

## Par difficulté

| Catégorie | Documents parfaits |
| --- | --- |
| Propre | 100,0 % (20/20) |
| Dégradation légère | 91,7 % (11/12) |
| Dégradation forte | 25,0 % (2/8) |

## Seuils de confiance

Mêmes lectures, seule la décision change. Un seuil plus strict envoie plus de documents en revue et devrait laisser passer moins d’erreurs.

| Seuil | Envoyés en revue | Faux positifs dangereux |
| --- | --- | --- |
| aucune | 22,5 % (9/40) | 0,0 % (0/40) |
| faible | 22,5 % (9/40) | 0,0 % (0/40) |
| moyenne | 27,5 % (11/40) | 0,0 % (0/40) |

## Erreurs

| Document | Champ | Verdict | Attendu | Lu |
| --- | --- | --- | --- | --- |
| 23-facture-legere.jpg | taxes | non lu | `1318.73` | `null` |
| 33-facture-forte.jpg | taxes | non lu | `89.79` | `null` |
| 34-facture-forte.jpg | fournisseur | faux | `"Studio Hypothèse inc."` | `"Studio Hypothèse inc"` |
| 34-facture-forte.jpg | numero | faux | `"F-8312"` | `"F-8212"` |
| 34-facture-forte.jpg | date | non lu | `"2026-07-09"` | `null` |
| 34-facture-forte.jpg | lignes | non lu | `[{"description":"Boîte de vis 4 mm","quantite":22,"prixUnitaire":18.61},{"description":"Heure de consultation","quantite":13,"prixUnitaire":174.21}]` | `null` |
| 34-facture-forte.jpg | sousTotal | non lu | `2674.15` | `null` |
| 34-facture-forte.jpg | taxes | non lu | `400.46` | `null` |
| 34-facture-forte.jpg | total | non lu | `3074.61` | `null` |
| 35-facture-forte.jpg | date | non lu | `"2025-09-23"` | `null` |
| 35-facture-forte.jpg | lignes | non lu | `[{"description":"Câble réseau 10 m","quantite":8,"prixUnitaire":48.48},{"description":"Lampe de bureau","quantite":14,"prixUnitaire":108.42},{"description":"Heure de consultation","quantite":16,"prixUnitaire":28.67},{"description":"Classeur à levier","quantite":2,"prixUnitaire":138.61},{"description":"Ramette de papier","quantite":2,"prixUnitaire":5.78}]` | `null` |
| 35-facture-forte.jpg | sousTotal | non lu | `2653.22` | `null` |
| 37-facture-forte.jpg | numero | non lu | `"2026/16966"` | `null` |
| 37-facture-forte.jpg | date | non lu | `"2026-09-27"` | `null` |
| 37-facture-forte.jpg | devise | non lu | `"EUR"` | `null` |
| 37-facture-forte.jpg | lignes | non lu | `[{"description":"Lampe de bureau","quantite":6,"prixUnitaire":95.29}]` | `null` |
| 38-facture-forte.jpg | numero | faux | `"F-80783"` | `"F-60783"` |
| 38-facture-forte.jpg | date | non lu | `"2026-06-02"` | `null` |
| 38-facture-forte.jpg | devise | non lu | `"USD"` | `null` |
| 38-facture-forte.jpg | lignes | non lu | `[{"description":"Box of 4 mm screws","quantite":14,"prixUnitaire":42.21},{"description":"Lever arch file","quantite":4,"prixUnitaire":17.17},{"description":"Office cleaning","quantite":18,"prixUnitaire":77.5},{"description":"Colour poster","quantite":1,"prixUnitaire":77.38},{"description":"Folding chair","quantite":22,"prixUnitaire":83.26}]` | `null` |
| 39-recu-forte.jpg | date | non lu | `"2025-11-16"` | `null` |

## Lire ces mesures

Le jeu est petit (40 documents) et entièrement synthétique. Un seul document change chaque taux de 2,5 point. La réponse d'un modèle varie d'un appel à l'autre : deux évaluations identiques peuvent différer légèrement. Ces chiffres ne prédisent pas la précision sur de vrais documents.
