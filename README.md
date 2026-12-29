# Paperflow

Plateforme de traitement de documents par IA : téléversement, extraction de données structurées avec Claude, validation automatique, revue humaine, traçabilité et suivi des coûts.

> **État : version 1, avec une première mesure de qualité.** Sur 40 documents fictifs lus par la vraie API Claude, 33 ont été lus sans aucune faute et aucune erreur n'a été validée automatiquement. Cette mesure porte sur le prompt v1. Le prompt actuel, v4, n'est pas encore mesuré.

![Vérification d'une facture dont le total est faux : le document à gauche, les champs lus à droite](docs/images/verification.png)

_Tous les documents montrés sont inventés._

## Qualité mesurée

| Mesure, sur 40 documents fictifs        | Résultat    |
| --------------------------------------- | ----------- |
| Validés automatiquement avec une erreur | 0           |
| Lus sans aucune faute                   | 33 (82,5 %) |
| Envoyés à une personne                  | 9 (22,5 %)  |
| Coût moyen par document                 | 0,0191 $ US |

Les 7 documents mal lus ont tous été envoyés à une personne, et 6 d'entre eux sont des images très dégradées. Mesure du 28 décembre 2026 avec `claude-opus-5-6` et le prompt v1 : [analyse et limites](docs/evaluation.md), [rapport complet](eval/reports/2026-12-28-v1-claude-opus-5-6-medium.md).

## Démarrer

Il faut seulement [Docker](https://docs.docker.com/get-started/get-docker/). Aucune clé API n'est nécessaire.

```bash
git clone https://github.com/Nilstraore/paperflow.git
cd paperflow
cp .env.example .env
docker compose up --build
```

La première construction télécharge les images et les dépendances, elle est donc plus longue que les suivantes.

## Comment vérifier que ça marche

1. <http://localhost:5173> affiche six documents fictifs et le bandeau « Mode démo : données simulées ».
2. Dépose un PDF : il passe de « En attente » à « Validé » en quelques secondes. Ouvre-le : ses coordonnées, son échéance et son client sont affichés.
3. L'onglet « À vérifier » liste les documents douteux. Ouvre-en un, corrige le champ annoté en rouge, puis valide.
4. « Fournisseurs » regroupe les documents validés, avec un total par devise.
5. « Tableau de bord » affiche la dépense simulée, le plafond et les documents par état.
6. <http://localhost:3000/health> répond `{"status":"ok","mode":"demo","database":"up"}`.
7. `docker compose ps --all` montre `db`, `api`, `worker` et `web` en `healthy`. `migrate` est `Exited (0)` : c'est normal, il prépare la base puis s'arrête.

<details>
<summary>Voir les autres écrans</summary>

![Liste des documents](docs/images/documents.png)

![Tableau de bord](docs/images/tableau-de-bord.png)

![Fournisseurs](docs/images/fournisseurs.png)

Sur un téléphone, la navigation passe en bas et les tableaux deviennent des cartes.

<img src="docs/images/telephone.png" alt="Détail d'une facture sur un téléphone" width="300">

</details>

## Commandes utiles

| Besoin                                    | Commande                                             |
| ----------------------------------------- | ---------------------------------------------------- |
| Arrêter                                   | `docker compose down`                                |
| Tout remettre à zéro, données comprises   | `docker compose down -v`                             |
| Lancer les tests                          | `docker compose run --rm api npm test`               |
| Vérifier le style                         | `docker compose run --rm api npm run lint`           |
| Vérifier les types                        | `docker compose run --rm api npm run typecheck`      |
| Parcours dans un navigateur (démo lancée) | `docker compose run --rm --build e2e`                |
| Essayer le script d'évaluation, sans clé  | `docker compose run --rm api npm run eval -- --mock` |
| Compter les documents à supprimer         | `docker compose run --rm api npm run purge`          |
| Lancer les images de production           | `docker compose --profile prod up --build`           |

Arrête la démo avec `docker compose down` avant de lancer la production : les deux utilisent les mêmes ports.

En démo, une modification dans `apps/api/src` ou `apps/web/src` est prise en compte sans redémarrage. Après une modification de `packages/shared`, d'une dépendance ou du schéma Prisma, relance `docker compose up --build`.

## Mode démo et mode réel

Par défaut (`LLM_MODE=mock`), l'application est en mode démo, gratuit et sans clé. Le mode réel se choisit dans `.env` avec `LLM_MODE=anthropic` et une clé dans `ANTHROPIC_API_KEY`. Si la clé est vide, l'application reste en mode démo et l'écrit dans les journaux.

**Le mode réel consomme des crédits à chaque document**, jusqu'à deux appels par document si le premier est refusé. Ton document est alors envoyé à l'API Claude.

En mode démo, le contenu du fichier n'est pas lu : les données sont inventées. Un mot dans le nom du fichier choisit le cas à montrer.

| Nom contenant | Résultat                                                 |
| ------------- | -------------------------------------------------------- |
| `recu`        | Un reçu au lieu d'une facture                            |
| `essai`       | Premier essai refusé, second accepté                     |
| `flou`        | Deux essais refusés, envoi en revue                      |
| `illisible`   | Un champ absent, envoi en revue                          |
| `incoherent`  | Total qui ne correspond pas aux montants, envoi en revue |
| `incertain`   | Total lu avec une confiance faible, envoi en revue       |
| `futur`       | Date dans le futur, envoi en revue                       |
| `panne`       | API en panne : trois tentatives espacées, puis échec     |
| autre         | Facture validée                                          |

Au premier démarrage, six documents fictifs sont créés : validés, en revue et rejeté. Ils ne sont pas ajoutés en mode réel, ni si la base contient déjà un document. En démo, ces fichiers contiennent leurs propres données, que le faux client retrouve.

Pour essayer sans interface :

```bash
curl -F file=@facture.pdf http://localhost:3000/documents
curl http://localhost:3000/documents
curl http://localhost:3000/reviews/queue
curl 'http://localhost:3000/documents?q=papeterie'
curl http://localhost:3000/suppliers
```

## Sécurité et coûts

Ces réglages sont dans `.env`.

| Réglage                | Effet                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `API_TOKEN`            | Protège l'API. Vide par défaut. L'interface demande alors le jeton                                |
| `DAILY_COST_LIMIT_USD` | Au-delà, les documents attendent le lendemain. Il peut être dépassé du prix des lectures en cours |
| `UPLOADS_PER_MINUTE`   | Limite les envois par adresse                                                                     |
| `RETENTION_DAYS`       | Âge à partir duquel `npm run purge -- --confirm` supprime les documents                           |

**Choisis un jeton avant d'ouvrir l'application à d'autres personnes**, et place-la derrière un serveur HTTPS. Sans HTTPS, le jeton circule en clair.

```bash
openssl rand -hex 32
```

## Ce qui part en vérification

Le fournisseur, la date, la devise et le total sont obligatoires. Le numéro, les lignes, le sous-total et les taxes peuvent manquer si le document ne les imprime pas. S'ils sont imprimés mais illisibles, une personne vérifie.

Les montants présents doivent toujours s'additionner. Si le document n'imprime que le total, il n'y a rien à recouper : seule la confiance du modèle compte.

Les coordonnées, l'échéance, la période et les modalités sont affichées et corrigeables, mais elles n'envoient jamais un document en vérification. **Leur exactitude n'est pas mesurée** : relis-les avant de t'en servir.

En mode réel, dépose `eval/exemples/contrat-abonnement.pdf` pour essayer un contrat fictif.

## Dépannage

- **« port is already allocated »** : un autre programme utilise le port. Change `WEB_PORT`, `API_PORT` ou `DB_PORT` dans `.env`.
- **Seuls `db` et `migrate` démarrent** : le fichier `.env` manque. Lance `cp .env.example .env`.
- **« Base de données : Injoignable »** : regarde `docker compose logs db`. Si tu as changé le mot de passe après le premier démarrage, l'ancien est resté dans le volume : `docker compose down -v` le supprime, avec toutes les données.
- **Droits refusés sur un volume** : les conteneurs n'utilisent pas le compte root. `docker compose down -v` recrée les volumes avec les bons droits, et supprime les données.
- **Le rechargement à chaud ne réagit pas sous Windows** : place le dépôt dans le système de fichiers de WSL 2, pas sous `C:\`.

## Structure

| Dossier           | Contenu                                                  |
| ----------------- | -------------------------------------------------------- |
| `apps/api`        | API NestJS et worker                                     |
| `apps/web`        | Interface React                                          |
| `e2e`             | Parcours Playwright                                      |
| `packages/shared` | Schémas zod et types partagés entre l'API et l'interface |

- [SPEC.md](SPEC.md) : ce qui est construit, et pourquoi.
- [docs/architecture.md](docs/architecture.md) : les services, le parcours d'un document et les décisions.
- [docs/confidentialite.md](docs/confidentialite.md) : ce qui est envoyé, gardé et supprimé.
- [docs/evaluation.md](docs/evaluation.md) : ce qui est mesuré, comment, et les résultats.
- [CLAUDE.md](CLAUDE.md) : règles de travail de l'assistant de développement.

## Limites connues

- La qualité est mesurée une seule fois, sur 40 documents fictifs et avec le prompt v1. La précision du prompt v4 et la précision sur de vrais documents ne sont pas connues.
- Le mode démo montre le parcours, pas la précision du modèle. Celle-ci se mesure avec `npm run eval` et une clé API.
- Un seul jeton pour tout le monde, sans comptes. Le nom du réviseur est déclaré, pas vérifié.
- Les fichiers sont sur le disque local, sans chiffrement.
- Deux familles de documents : les factures (contrats, relevés et devis compris) et les reçus.
- La recherche ignore les majuscules, mais pas les accents. Deux orthographes d'un même fournisseur donnent deux fournisseurs.
- La montée en charge n'a pas été testée.

## Licence

[MIT](LICENSE)
