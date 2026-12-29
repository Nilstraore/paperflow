# Paperflow

Plateforme de traitement de documents par IA : téléversement, extraction de données structurées avec Claude, validation automatique, revue humaine, traçabilité et suivi des coûts.

> **État : jalon J0.** Les fondations sont en place : API, worker, base de données et page d'état démarrent dans Docker. Le téléversement et l'extraction ne sont pas encore développés.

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

1. <http://localhost:5173> affiche « En ligne », « Connectée » et le bandeau « Mode démo : données simulées ».
2. <http://localhost:3000/health> répond `{"status":"ok","mode":"demo","database":"up"}`.
3. `docker compose ps --all` montre `db`, `api`, `worker` et `web` en `healthy`. `migrate` est `Exited (0)` : c'est normal, il prépare la base puis s'arrête.

## Commandes utiles

| Besoin                                  | Commande                                        |
| --------------------------------------- | ----------------------------------------------- |
| Arrêter                                 | `docker compose down`                           |
| Tout remettre à zéro, données comprises | `docker compose down -v`                        |
| Lancer les tests                        | `docker compose run --rm api npm test`          |
| Vérifier le style                       | `docker compose run --rm api npm run lint`      |
| Vérifier les types                      | `docker compose run --rm api npm run typecheck` |
| Lancer les images de production         | `docker compose --profile prod up --build`      |

Arrête la démo avec `docker compose down` avant de lancer la production : les deux utilisent les mêmes ports.

En démo, une modification dans `apps/api/src` ou `apps/web/src` est prise en compte sans redémarrage. Après une modification de `packages/shared`, d'une dépendance ou du schéma Prisma, relance `docker compose up --build`.

## Mode démo et mode réel

Par défaut (`LLM_MODE=mock`), l'application est en mode démo, gratuit et sans clé. Le mode réel se choisit dans `.env` avec `LLM_MODE=anthropic` et une clé dans `ANTHROPIC_API_KEY`. Si la clé est vide, l'application reste en mode démo et l'écrit dans les journaux.

Au jalon J0, aucun appel à l'API Claude n'existe encore : le mode est seulement affiché. À partir du jalon J2, le mode réel consommera des crédits.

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
| `packages/shared` | Schémas zod et types partagés entre l'API et l'interface |

- [SPEC.md](SPEC.md) : ce qui est construit, et pourquoi.
- [CLAUDE.md](CLAUDE.md) : règles de travail de l'assistant de développement.

## Limites connues

- L'API n'a pas encore d'authentification. Les ports ne sont ouverts que sur ta machine (`127.0.0.1`).
- Données synthétiques seulement : aucun vrai document personnel ne doit entrer dans ce dépôt.

## Licence

[MIT](LICENSE)
