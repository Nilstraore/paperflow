# Architecture

## Les services

```mermaid
flowchart LR
  navigateur([Navigateur]) --> web[web<br/>React, nginx ou Vite]
  web -- /api --> api[api<br/>NestJS]
  api -- document et traitement --> db[(PostgreSQL)]
  api -- fichier --> volume[(Volume uploads)]
  worker[worker<br/>NestJS sans HTTP] -- prend un traitement --> db
  worker -- lit le fichier --> volume
  worker -- mode réel seulement --> claude[API Claude]
```

L'API et le worker partagent le même code et la même image. Seul le point d'entrée change : `main.ts` ou `worker.ts`. L'API répond tout de suite. Le worker fait le travail lent.

## Le parcours d'un document

```mermaid
flowchart TD
  depot[Téléversement] --> type{Type et taille acceptés ?}
  type -- non --> refus[Refusé : 413 ou 415]
  type -- oui --> doublon{Même SHA-256 déjà connu ?}
  doublon -- oui --> existant[Document existant renvoyé]
  doublon -- non --> file[UPLOADED<br/>en file d'attente]
  file --> plafond{Plafond de coût atteint ?}
  plafond -- oui --> attente[Attend le lendemain]
  plafond -- non --> lecture[PROCESSING<br/>lecture par le modèle]
  lecture -- API en panne --> reprise[Nouvelle tentative espacée]
  reprise -- 3 échecs --> echec[FAILED]
  lecture --> schema{Conforme au schéma ?}
  schema -- non, premier essai --> lecture
  schema -- non, second essai --> revue
  schema -- oui --> regles{Règles métier et confiance ?}
  regles -- tout est bon --> valide[VALIDATED]
  regles -- un doute --> revue[NEEDS_REVIEW]
  revue -- une personne valide --> valide
  revue -- une personne rejette --> rejete[REJECTED]
```

Un document terminé ou en revue peut être relancé à la main. Il repasse alors par la file, et ses anciennes lectures restent dans l'historique.

## Où trouver quoi

Tous ces chemins sont dans `apps/api/src`.

| Dossier      | Rôle                                                                |
| ------------ | ------------------------------------------------------------------- |
| `documents`  | Téléversement, liste, détail. `document-status.ts` change les états |
| `jobs`       | File d'attente, reprise après panne, nouvelles tentatives           |
| `extraction` | Appel au modèle, validation, second essai. Les prompts sont à côté  |
| `llm`        | Interface `LlmClient`, vrai client et faux client                   |
| `reviews`    | File de revue, corrections, décisions                               |
| `costs`      | Plafond de dépense par jour                                         |
| `stats`      | Chiffres du tableau de bord                                         |
| `suppliers`  | Fournisseurs, déduits des documents validés                         |
| `security`   | Jeton, en-têtes, limites de débit                                   |
| `retention`  | Suppression après la durée de conservation                          |
| `evaluation` | Mesure de la qualité sur le jeu de référence                        |

Les schémas zod et les règles métier sont dans `packages/shared`. L'API et l'interface utilisent donc exactement les mêmes.

## Ce qui garantit la cohérence

- **Un seul endroit change l'état d'un document.** `changeStatus` vérifie que le passage est permis et écrit l'événement d'audit dans la même transaction. Aucun changement n'échappe à l'historique.
- **Le document et son traitement sont créés ensemble.** Un document ne peut pas rester en attente sans traitement.
- **Un worker en panne ne bloque rien.** Il signale régulièrement qu'il travaille. Sans nouvelles pendant `JOB_TIMEOUT_SECONDS`, un autre worker reprend le document, et le premier ne peut plus écrire son résultat.
- **Une reprise peut coûter un appel de plus.** Si le worker s'arrête après la réponse du modèle mais avant l'enregistrement, le document est relu.

## Observabilité

Les journaux sont en JSON, une ligne par événement. Chaque ligne porte `requestId` dans l'API ou `documentId` dans le worker. L'identifiant de requête est aussi renvoyé dans l'en-tête `X-Request-Id`.

```bash
docker compose logs worker | grep <identifiant du document>
```

Chaque lecture enregistre le modèle, la version du prompt, les jetons, le coût, la durée et le numéro d'essai. Le tableau de bord additionne ces lignes.

## Décisions

- [ADR 1 : sortie structurée par un outil](adr/0001-sortie-structuree-par-outil.md)
- [ADR 2 : file d'attente dans PostgreSQL](adr/0002-file-dans-postgresql.md)
- [ADR 3 : données synthétiques seulement](adr/0003-donnees-synthetiques.md)
