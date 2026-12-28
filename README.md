# Paperflow

Plateforme de traitement de documents par IA : téléversement, extraction de données structurées avec Claude, validation automatique, revue humaine, traçabilité et suivi des coûts.

> **État : jalon J0 en cours.** Seul le socle du monorepo est en place. L'API, l'interface et le démarrage avec Docker arrivent dans les prochaines pull requests.

- [SPEC.md](SPEC.md) : ce qui est construit, et pourquoi.
- [CLAUDE.md](CLAUDE.md) : règles de travail de l'assistant de développement.

## Structure

| Dossier           | Contenu                                                  |
| ----------------- | -------------------------------------------------------- |
| `packages/shared` | Schémas zod et types partagés entre l'API et l'interface |
| `apps/`           | API NestJS et interface React (à venir)                  |

## Vérifications

Avec Node.js 24 :

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

Sans installer Node.js, avec Docker seulement :

```bash
docker run --rm -v "$PWD":/src:ro -w /app node:24-alpine sh -c \
  "cp -r /src/. . && rm -rf node_modules && npm ci && npm run lint && npm run typecheck && npm test && npm run build"
```

## Confidentialité

Aucun vrai document personnel ne doit entrer dans ce dépôt : tous les exemples sont synthétiques.

## Licence

[MIT](LICENSE)
