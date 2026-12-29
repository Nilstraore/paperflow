# Évaluation de la qualité

> **Aucune mesure réelle n'est encore publiée.** Le jeu, le script et les configurations sont prêts. Les tableaux ci-dessous se rempliront avec de vrais rapports, même décevants.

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

Le cahier des charges demande un prompt v2 **justifié par les erreurs observées**. Ce n'est pas encore possible sans première évaluation. La version actuelle répond donc à des ambiguïtés trouvées en écrivant le jeu :

| Ambiguïté dans v1                                                          | Réponse de v2                                   |
| -------------------------------------------------------------------------- | ----------------------------------------------- |
| « Ne calcule pas » contredit un document qui imprime TPS et TVQ séparément | Seule exception : additionner les taxes         |
| 04/03/2026 peut être le 4 mars ou le 3 avril                               | Jour d'abord dans un document en français       |
| Le numéro de commande ou de client peut être pris pour celui de la facture | Le champ est défini, et ses voisins sont nommés |
| Un total coupé peut être recalculé à partir des taxes                      | `null`, même si un calcul est possible          |
| « Un léger doute » n'est pas une définition                                | Chaque niveau de confiance est décrit           |

Après la première évaluation, relis la section « Erreurs » du rapport : garde dans v2 ce qui corrige une erreur réelle, dans une version v3 si v2 a déjà servi.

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

## Résultats

| Comparaison            | Rapports | Conclusion |
| ---------------------- | -------- | ---------- |
| 1. Prompt v1 et v2     | à faire  | à faire    |
| 2. Deux modèles        | à faire  | à faire    |
| 3. Images prétraitées  | à faire  | à faire    |
| 4. Seuils de confiance | à faire  | à faire    |

## Comment conclure honnêtement

- Regarde d'abord les faux positifs dangereux, ensuite les documents parfaits, puis le coût.
- Le jeu compte 40 documents. Un écart de un ou deux documents peut venir du hasard : relance la même configuration avant de conclure.
- Le jeu a servi à écrire v2. Un bon résultat de v2 sur ce jeu ne garantit pas le même gain ailleurs.
- L'OCR local avec Tesseract, facultatif dans le cahier des charges, n'est pas fait.
