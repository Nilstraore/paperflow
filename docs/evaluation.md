# Évaluation de la qualité

> **Une mesure réelle est publiée : le prompt v1, le 28 décembre 2026.** L'application utilise aujourd'hui le prompt v4, qui n'est pas encore mesuré : ces chiffres ne le décrivent pas. Trois des quatre comparaisons restent à faire.

## Première mesure

Les 40 documents fictifs du jeu ont été lus par la vraie API Claude, avec `claude-opus-5-6`, l'effort `medium` et le prompt v1. [Rapport complet](../eval/reports/2026-12-28-v1-claude-opus-5-6-medium.md).

| Mesure                                              | Résultat    |
| --------------------------------------------------- | ----------- |
| Validés automatiquement avec une erreur (dangereux) | 0 sur 40    |
| Documents parfaits, tous les champs justes          | 33 sur 40   |
| Envoyés à une personne                              | 9 sur 40    |
| Coût moyen par document                             | 0,0191 $ US |
| Durée moyenne par document                          | 2,9 s       |

| Qualité du document | Documents parfaits |
| ------------------- | ------------------ |
| Propre              | 20 sur 20          |
| Dégradation légère  | 11 sur 12          |
| Dégradation forte   | 2 sur 8            |

### Ce que cela montre

- **Aucune erreur n'est passée sans relecture.** Les 7 documents mal lus font partie des 9 envoyés à une personne.
- **La qualité de l'image décide presque tout.** 6 des 7 documents mal lus sont très dégradés.
- **Le modèle préfère s'abstenir.** Sur 21 champs en erreur, 18 sont restés vides et 3 sont faux : deux numéros de facture avec un chiffre confondu, et un point oublié à la fin d'un nom.
- **Deux documents bien lus ont quand même été relus.** Le jeu contient justement deux factures avec un rabais, dont les montants imprimés ne s'additionnent pas. Ce sont très probablement elles.

### Ce que cela ne montre pas

- **Zéro erreur sur 40 ne veut pas dire zéro risque.** Avec un si petit jeu, le vrai taux pourrait aller jusqu'à environ 7 % (borne haute à 95 %).
- Les documents sont fictifs : la précision sur de vrais documents n'est pas mesurée.
- Une seule exécution a été faite. Une autre peut donner un résultat légèrement différent.

### Refaire cette mesure

L'évaluation a été lancée avant l'ajout des prompts v3 et v4. `main` était alors au commit `5d7ddc9`. Le jeu porte l'empreinte `a3e25ac8b200`, inchangée depuis. Compte moins de 1 $ US.

```bash
docker compose run --rm api npm run eval -- --prompt v1 --model claude-opus-5-6 --effort medium
```

Le jeu de référence et les règles de comparaison sont décrits dans [eval/README.md](../eval/README.md).

## Ce qui est comparé

Chaque comparaison ne change qu'un seul réglage. Sinon, on ne saurait pas lequel a produit l'effet.

| Nº  | Question                                          | Réglage qui change            |
| --- | ------------------------------------------------- | ----------------------------- |
| 1   | Un prompt plus précis, avec exemples, aide-t-il ? | `--prompt v1` puis `v2`       |
| 2   | Un petit modèle suffit-il ?                       | `--model`                     |
| 3   | Redresser et contraster les images aide-t-il ?    | avec et sans `--preprocess`   |
| 4   | Quel seuil de confiance choisir ?                 | aucun nouvel appel nécessaire |

La comparaison 4 est dans chaque rapport : les mêmes lectures sont jugées avec les trois seuils.

## Commandes

Elles demandent une clé dans `.env` et consomment des crédits. Chaque lecture du jeu s'arrête à 5 dollars américains.

```bash
# Référence
docker compose run --rm api npm run eval -- --prompt v1

# 1. Prompt
docker compose run --rm api npm run eval -- --prompt v2

# 2. Modèle
docker compose run --rm api npm run eval -- --prompt v1 --model claude-haiku-5-5

# 3. Images
docker compose run --rm api npm run eval -- --prompt v1 --preprocess

# Tableau côte à côte, à coller ci-dessous
docker compose run --rm api npm run eval:compare -- <rapport 1> <rapport 2>
```

## Pourquoi ce prompt v2

Le cahier des charges demande un prompt v2 **justifié par les erreurs observées**. v2 a été écrit avant la première mesure : il répond à des ambiguïtés trouvées en écrivant le jeu, pas à des erreurs constatées.

| Ambiguïté dans v1                                                          | Réponse de v2                                   |
| -------------------------------------------------------------------------- | ----------------------------------------------- |
| « Ne calcule pas » contredit un document qui imprime TPS et TVQ séparément | Seule exception : additionner les taxes         |
| 04/03/2026 peut être le 4 mars ou le 3 avril                               | Jour d'abord dans un document en français       |
| Le numéro de commande ou de client peut être pris pour celui de la facture | Le champ est défini, et ses voisins sont nommés |
| Un total coupé peut être recalculé à partir des taxes                      | `null`, même si un calcul est possible          |
| « Un léger doute » n'est pas une définition                                | Chaque niveau de confiance est décrit           |

La première mesure n'en confirme qu'une partie. Sur deux documents dont le sous-total et le total sont bien lus, seules les taxes sont restées vides : c'est ce que v2 cherche à corriger. Aucune date n'a été mal interprétée, et aucun total coupé n'a été recalculé. La plupart des autres erreurs viennent d'images peu lisibles, qu'un prompt ne corrigera sans doute pas.

## Pourquoi un prompt v3

Un essai réel sur un contrat d'abonnement a montré que v1 et v2 envoyaient en vérification un document bien lu, parce qu'il n'imprime ni sous-total ni numéro de facture. v3 change trois choses :

- il accepte les contrats, les relevés et les devis ;
- il sépare une information **absente** du document d'une information **illisible** ;
- il dit quel numéro et quelle date choisir quand il y en a plusieurs.

## Pourquoi un prompt v4

v4 reprend v3 mot pour mot et ajoute un bloc : coordonnées du fournisseur et du client, échéance, période, modalités, bon de commande. L'outil envoyé au modèle change aussi, seulement pour v4.

Le rapport compare toujours les mêmes champs. Il dit donc si le bloc ajouté dégrade la lecture des montants, mais **il ne mesure pas les informations ajoutées** : le jeu de référence n'en contient pas.

**v4 est la version par défaut, mais ni v3 ni v4 n'est mesurée.** Compare-les à v1 sur le jeu de référence, avant de leur faire confiance :

```bash
docker compose run --rm api npm run eval -- --prompt v3
docker compose run --rm api npm run eval -- --prompt v4
```

Le risque à surveiller depuis v3 : une information coupée que le modèle déclarerait absente. Le document serait alors validé avec un champ vide. Le jeu ne contient pas de contrat, pour garder la même empreinte. Un contrat fictif est dans `eval/exemples`.

## Résultats des comparaisons

| Comparaison            | État                                                              | Conclusion               |
| ---------------------- | ----------------------------------------------------------------- | ------------------------ |
| 1. Prompt v1 et v2     | v1 mesuré, v2 pas encore                                          | Aucune                   |
| 2. Deux modèles        | Un seul modèle mesuré                                             | Aucune                   |
| 3. Images prétraitées  | Pas encore mesuré                                                 | Aucune                   |
| 4. Seuils de confiance | [Mesuré](../eval/reports/2026-12-28-v1-claude-opus-5-6-medium.md) | Garder le seuil `faible` |

Le détail de la comparaison 4, sur les mêmes 40 lectures :

| Seuil             | Envoyés à une personne | Erreurs validées automatiquement |
| ----------------- | ---------------------- | -------------------------------- |
| `aucune`          | 9 sur 40               | 0                                |
| `faible` (choisi) | 9 sur 40               | 0                                |
| `moyenne`         | 11 sur 40              | 0                                |

Le seuil `moyenne` ajoute deux relectures sans éviter aucune erreur de plus. `aucune` et `faible` donnent le même résultat sur ce jeu. `faible` est gardé par prudence, pas parce qu'il serait meilleur.

## Comment conclure honnêtement

- Regarde d'abord les faux positifs dangereux, ensuite les documents parfaits, puis le coût.
- Le jeu compte 40 documents. Un écart de un ou deux documents peut venir du hasard : relance la même configuration avant de conclure.
- Le jeu a servi à écrire v2. Un bon résultat de v2 sur ce jeu ne garantit pas le même gain ailleurs.
- L'OCR local avec Tesseract, facultatif dans le cahier des charges, n'est pas fait.
