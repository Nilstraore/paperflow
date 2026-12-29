# Évaluation de l'extraction

`dataset/` contient 40 documents entièrement fictifs. Chacun est accompagné d'un fichier `*.expected.json` : ce qui est imprimé sur le document, donc ce que le modèle devrait lire.

| Difficulté         | Documents | Défauts                                                       |
| ------------------ | --------- | ------------------------------------------------------------- |
| Propre             | 20        | PDF ou image nette                                            |
| Dégradation légère | 12        | JPEG, page penchée de 1 à 3 degrés, léger flou et léger bruit |
| Dégradation forte  | 8         | Basse résolution, page penchée de 4 à 8 degrés, encre pâle    |

Cinq documents contiennent un piège, décrit dans leur champ `particularite` : un rabais qui rend les montants incohérents (2), un bas de page coupé (2) et une instruction adressée au modèle (1).

## Lancer une évaluation

```bash
# Sans clé : vérifie que le script fonctionne, ne mesure rien.
docker compose run --rm api npm run eval -- --mock

# Avec une clé dans .env : consomme des crédits.
docker compose run --rm api npm run eval
docker compose run --rm api npm run eval -- --limit 3
docker compose run --rm api npm run eval -- --help
```

Le rapport est écrit dans `reports/`, en Markdown et en JSON. La lecture s'arrête à 5 dollars américains, sauf avec `--max-cost`.

Commence par `--limit 3` : le coût moyen affiché dans le rapport permet d'estimer celui des 40 documents.

Sous Linux, si l'écriture du rapport est refusée, le dossier `eval/` n'appartient pas à l'utilisateur 1000 du conteneur. Donne-lui le droit d'écriture avec `chmod o+w eval/reports`.

## Règles de comparaison

- Texte : sans tenir compte des majuscules ni des espaces répétés. Les accents comptent.
- Montants : égaux au centime.
- Lignes de facture : même nombre, même ordre, toutes les valeurs justes.
- Taxes : si plusieurs taxes sont imprimées, la valeur attendue est leur somme.
- Champ absent du document : la bonne réponse est `null`. Une valeur est comptée comme « inventée ».

## Changer le jeu

Le jeu est figé, pour que deux rapports soient comparables. Il est produit par `npm run generate-docs`, à partir d'une graine fixe. Tout changement se note dans [CHANGELOG.md](CHANGELOG.md), car les rapports précédents ne sont alors plus comparables. L'empreinte écrite dans chaque rapport permet de le vérifier.
