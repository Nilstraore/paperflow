# Paperflow — Cahier des charges

> Plateforme de traitement de documents par IA : téléversement, extraction de données structurées avec Claude, validation automatique, revue humaine, traçabilité et suivi des coûts.
> Projet personnel public, développé avec Claude Code sous la direction de l'auteur (Cheick Omar Nils Traoré).

Version du document : 1.0 — décembre 2026

---

## 0. Comment utiliser ce document

1. Ce fichier (`SPEC.md`) décrit **quoi** construire et **pourquoi**. `CLAUDE.md` décrit **comment** Claude Code doit travailler.
2. Les deux fichiers sont placés à la racine du dépôt avant la première ligne de code.
3. Le projet est conçu pour être **entièrement exécuté dans Docker** (section 3.1). Le travail suit les **jalons** de la section 12, un à la fois. Chaque jalon devient une issue GitHub, une branche, une pull request.
4. L'auteur **lit, comprend, teste et valide chaque pull request**. Si l'auteur ne peut pas expliquer un morceau de code, ce morceau n'est pas fusionné. C'est la règle la plus importante du projet : le but est d'apprendre et de pouvoir défendre le résultat en entrevue.

## 1. Contexte et objectifs

### 1.1 Problème
Les entreprises reçoivent des documents (factures, reçus, formulaires) de qualité variable : PDF volumineux, photos floues, scans inclinés. Les saisir à la main est lent et source d'erreurs. Un modèle de langage peut extraire les champs, mais **sa sortie ne doit jamais être crue sur parole** : il faut valider, contrôler les erreurs, prévoir une validation humaine, tracer chaque décision et mesurer les coûts.

### 1.2 Objectif du projet
Construire un prototype crédible, testé et documenté qui démontre ces pratiques :
- extraction de données structurées (JSON) à partir de documents avec Claude ;
- validation par schéma, nouvel essai guidé par l'erreur, bascule vers une revue humaine ;
- mesure de la qualité sur un jeu de documents de référence ;
- traçabilité complète et suivi des coûts et des performances ;
- protection des données personnelles (Loi 25) dès la conception.

### 1.3 Objectifs d'apprentissage de l'auteur (pourquoi ce projet existe)
- Maîtriser **Node.js + TypeScript côté serveur** (jusqu'ici surtout Python, PHP, Laravel, React).
- Découvrir **NestJS**, **Prisma** et **PostgreSQL** dans un projet complet.
- Travailler l'**IA appliquée aux documents** : prompts, sorties structurées, évaluation.
- Pratiquer le **développement guidé par spécification** avec un agent de code (Claude Code), en gardant la responsabilité du code.

### 1.4 Hors périmètre (à ne pas faire dans la v1)
- Aucune vraie pièce d'identité, aucun vrai document de client (voir section 9).
- Pas d'authentification multi-entreprise complexe, pas de paiement, pas de mobile.
- Pas d'entraînement ou d'hébergement de modèles ; on utilise l'API.
- Pas de promesse de précision : on **mesure**, on ne suppose pas.

## 2. Utilisateurs et scénarios

| Rôle | Besoin |
|---|---|
| **Opérateur** | Téléverser des documents, voir le statut, corriger ce que l'IA n'est pas sûre d'avoir lu |
| **Réviseur** | Traiter la file « à vérifier » : comparer le document et les champs extraits, corriger, valider ou rejeter |
| **Responsable** | Voir les coûts, le taux de documents envoyés en revue, la précision mesurée |

Scénarios principaux :
1. L'opérateur téléverse une facture PDF → extraction → validation OK → statut `VALIDATED`.
2. L'opérateur téléverse une photo floue → extraction invalide après 2 essais → statut `NEEDS_REVIEW` → le réviseur corrige → `VALIDATED`.
3. Le responsable consulte le tableau de bord : nombre de documents, coût total, coût moyen, % en revue, précision sur le jeu de référence.

## 3. Pile technologique

| Couche | Choix | Raison |
|---|---|---|
| Langage | **TypeScript** (mode strict) partout | Aligné avec l'écosystème visé |
| Back-end | **Node.js 22 + NestJS** | Modules, injection de dépendances, validation, tests |
| Base de données | **PostgreSQL 16** | Fiable, JSONB pour stocker les extractions |
| ORM | **Prisma** (migrations versionnées) | Typage de bout en bout |
| Front-end | **React + Vite + TypeScript**, TanStack Query | Déjà maîtrisé ; on se concentre sur le back-end |
| IA | **API Claude** via `@anthropic-ai/sdk` | Lecture de PDF et d'images, sorties structurées par outil (tool use) |
| Validation | **zod** (schémas partagés front/back) | Une seule source de vérité |
| Tests | **Vitest** (unitaires), **Supertest** (API), **Playwright** (1 à 2 parcours) | Pratiques de qualité |
| Qualité | ESLint, Prettier, `tsc --noEmit` | Style et typage vérifiés en CI |
| CI/CD | **GitHub Actions** | Lint, types, tests à chaque pull request |
| Conteneurs | **Docker Compose** : PostgreSQL, API, worker, front, le tout lancé par **une seule commande** | N'importe qui teste le projet en local sans rien installer d'autre que Docker |
| Dépôt | **GitHub public**, monorepo | Visible pour les recruteurs |

Structure du dépôt :
```
paperflow/
├── apps/
│   ├── api/            # NestJS
│   └── web/            # React + Vite
├── packages/
│   └── shared/         # schémas zod, types partagés
├── eval/               # jeu de référence + script d'évaluation
├── scripts/            # génération de documents synthétiques
├── docs/               # architecture, décisions (ADR), confidentialité
├── .github/workflows/
├── docker-compose.yml
├── .env.example
├── SPEC.md
├── CLAUDE.md
└── README.md
```

### 3.1 Exigence : tout tester en local avec une seule commande

**Le projet entier doit tourner dans des conteneurs Docker.** Un recruteur, un réviseur ou l'auteur doit pouvoir faire :

```bash
git clone https://github.com/<compte>/paperflow.git
cd paperflow
cp .env.example .env      # valeurs par défaut utilisables telles quelles
docker compose up --build
```
puis ouvrir `http://localhost:5173` (interface) et `http://localhost:3000/health` (API). **Rien d'autre à installer** : ni Node.js, ni PostgreSQL, ni dépendances.

Conteneurs :

| Service | Rôle |
|---|---|
| `db` | PostgreSQL 16, volume nommé pour conserver les données |
| `migrate` | Exécute `prisma migrate deploy` puis le script de données de démonstration (`seed`), puis s'arrête |
| `api` | API NestJS (attend que `db` soit prêt via un `healthcheck`) |
| `worker` | Traite la file de documents (même image que `api`, autre commande) |
| `web` | Interface React servie par Vite en développement ou par Nginx dans le profil production |

Exigences précises :
- **Mode démo sans clé API (par défaut)** : si `ANTHROPIC_API_KEY` est vide, l'application utilise un **faux client Claude** (`LLM_MODE=mock`) qui renvoie des extractions prédéfinies, y compris des cas invalides et flous, pour que tout le flux (validation, revue humaine, audit, coûts simulés) soit testable gratuitement. Un bandeau visible dans l'interface indique « Mode démo : données simulées ».
- **Mode réel** : avec `LLM_MODE=anthropic` et une clé valide dans `.env`, les appels vont à l'API Claude. Le README explique clairement que cela consomme des crédits et propose le plafond de coût (section 11).
- **Données de démonstration** : le `seed` crée quelques documents synthétiques déjà traités (validé, en revue, rejeté) pour que l'interface ne soit pas vide au premier lancement.
- **Fichiers téléversés** dans un volume Docker (`uploads`) ; supprimer le volume remet tout à zéro (`docker compose down -v`).
- **Dockerfiles** : construction en plusieurs étapes (build puis exécution), image finale légère, exécution avec un **utilisateur non root**, `.dockerignore` pour exclure `node_modules`, `.env` et `.git`.
- **Santé** : chaque service a un `healthcheck` ; `docker compose ps` montre `healthy`.
- **Profils** : `docker compose up` (démo/développement, rechargement à chaud grâce à des volumes) et `docker compose --profile prod up` (images de production, Nginx pour le front).
- **Tests dans Docker aussi** : `docker compose run --rm api npm test` exécute les tests sans configuration locale. La CI utilise les mêmes images.
- **Aucun secret dans les images** : les variables viennent de `.env` au démarrage, jamais copiées dans l'image.
- **Ports configurables** dans `.env` pour éviter les conflits (`WEB_PORT`, `API_PORT`, `DB_PORT`).
- **Documentation** : `README.md` commence par ces 4 commandes, suivies de « Comment vérifier que ça marche » (3 vérifications) et de « Dépannage » (port occupé, base non prête, droits sur le volume).

Résultat attendu : *« je clone, je lance une commande, ça marche »*.

## 4. Architecture

### 4.1 Flux de traitement d'un document
```
Téléversement ──► Stockage + empreinte (SHA-256) ──► File de traitement
                                                        │
                                         Extraction avec Claude (outil JSON)
                                                        │
                                           Validation par schéma (zod)
                                          │                        │
                                       valide                  invalide
                                          │                        │
                                  Règles métier           Nouvel essai (max 2)
                                          │               avec l'erreur en entrée
                              ┌───────────┴───────┐               │
                           cohérent           incohérent      toujours invalide
                              │                   │               │
                          VALIDATED          NEEDS_REVIEW ◄────────┘
                                                  │
                                      Revue humaine (corriger / valider / rejeter)
                                                  │
                                       VALIDATED  ou  REJECTED
```
À chaque flèche, un **événement d'audit** est écrit.

### 4.2 Choix de conception importants
- **Sortie structurée par outil (tool use)** : on déclare un outil `enregistrer_extraction` dont le schéma d'entrée décrit les champs. Le modèle répond en appelant l'outil, ce qui réduit les JSON mal formés. La sortie est **quand même validée par zod** : on ne fait pas confiance au modèle.
- **Traitement asynchrone** : l'API répond tout de suite (202) ; un worker traite la file. Version simple : table `Job` dans PostgreSQL avec verrouillage (`FOR UPDATE SKIP LOCKED`), pas de Redis dans la v1.
- **Idempotence** : un même fichier (même SHA-256) n'est pas retraité deux fois sans demande explicite.
- **Versionnage des prompts** : chaque extraction enregistre `promptVersion` et le `model` utilisé, pour comparer.
- **Règles métier après le schéma** : par exemple `total = somme des lignes (à 1 cent près)`, date non future, devise reconnue. Un écart envoie en revue, il ne corrige pas silencieusement.
- **Aucune donnée personnelle dans les journaux** : on journalise des identifiants, pas le contenu des documents.

## 5. Modèle de données (Prisma)

```prisma
enum DocumentStatus { UPLOADED PROCESSING NEEDS_REVIEW VALIDATED REJECTED FAILED }

model Document {
  id          String   @id @default(uuid())
  filename    String
  mimeType    String
  sizeBytes   Int
  sha256      String   @unique
  storagePath String
  status      DocumentStatus @default(UPLOADED)
  createdAt   DateTime @default(now())
  extractions Extraction[]
  reviews     Review[]
  events      AuditEvent[]
}

model Extraction {
  id           String   @id @default(uuid())
  documentId   String
  document     Document @relation(fields: [documentId], references: [id])
  attempt      Int
  model        String
  promptVersion String
  rawOutput    Json
  parsed       Json?
  valid        Boolean
  errors       Json?
  inputTokens  Int
  outputTokens Int
  costUsd      Decimal  @db.Decimal(10, 6)
  latencyMs    Int
  createdAt    DateTime @default(now())
}

model Review {
  id            String   @id @default(uuid())
  documentId    String
  document      Document @relation(fields: [documentId], references: [id])
  reviewer      String
  decision      String   // VALIDATED | REJECTED
  correctedJson Json?
  comment       String?
  createdAt     DateTime @default(now())
}

model AuditEvent {
  id         String   @id @default(uuid())
  documentId String?
  document   Document? @relation(fields: [documentId], references: [id])
  action     String   // ex. DOCUMENT_UPLOADED, EXTRACTION_ATTEMPTED, REVIEW_REQUESTED
  actor      String   // "system" ou nom de l'utilisateur
  meta       Json?
  createdAt  DateTime @default(now())
}

model Job {
  id         String   @id @default(uuid())
  documentId String
  state      String   // PENDING | RUNNING | DONE | FAILED
  attempts   Int      @default(0)
  lockedAt   DateTime?
  createdAt  DateTime @default(now())
}

model PricingConfig {      // prix par million de jetons, modifiable sans redéployer
  model        String @id
  inputPerMTok Decimal @db.Decimal(10, 4)
  outputPerMTok Decimal @db.Decimal(10, 4)
}
```
Index à prévoir : `Document.status`, `Extraction.documentId`, `AuditEvent.documentId`, `Job.state`.

## 6. Schémas de documents (v1)

Deux types, pour montrer l'extensibilité sans s'éparpiller :

**Facture**
```ts
export const InvoiceSchema = z.object({
  fournisseur: z.string().min(1),
  numero: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  devise: z.string().length(3),
  lignes: z.array(z.object({
    description: z.string(),
    quantite: z.number().positive(),
    prixUnitaire: z.number().nonnegative(),
  })).min(1),
  sousTotal: z.number().nonnegative(),
  taxes: z.number().nonnegative(),
  total: z.number().nonnegative(),
});
```
Règle métier : `sousTotal + taxes ≈ total` et `somme(lignes) ≈ sousTotal` (tolérance 0,01).

**Reçu** : fournisseur, date, total, devise, moyen de paiement (optionnel).

Chaque champ lisible partiellement doit pouvoir être `null` avec une **confiance** déclarée par le modèle (`faible | moyenne | haute`) ; une confiance « faible » sur un champ critique déclenche la revue.

## 7. API (REST)

| Méthode | Route | Description |
|---|---|---|
| POST | `/documents` | Téléverser un fichier (PDF, PNG, JPG ; taille max configurable). Retourne 202 + id |
| GET | `/documents` | Liste paginée, filtre par statut |
| GET | `/documents/:id` | Détail : statut, dernière extraction, historique |
| POST | `/documents/:id/reprocess` | Relancer l'extraction (explicite) |
| GET | `/reviews/queue` | Documents `NEEDS_REVIEW` |
| POST | `/documents/:id/review` | Décision du réviseur : `VALIDATED` (avec JSON corrigé) ou `REJECTED` |
| GET | `/documents/:id/audit` | Événements d'audit |
| GET | `/stats` | Nombre de documents, coût total, coût moyen, % en revue, latence moyenne |
| GET | `/health` | Santé de l'API et de la base |

Règles communes : validation des entrées avec zod ou `class-validator`, codes HTTP cohérents, erreurs au même format, limites de taille et de type MIME vérifiées côté serveur (pas seulement l'extension).

## 8. Interface (React)

Écrans minimaux :
1. **Documents** : téléversement par glisser-déposer, liste avec statut, filtre.
2. **Détail** : aperçu du document à gauche, champs extraits à droite, historique des tentatives, coût.
3. **File de revue** : liste des documents à vérifier ; écran de correction avec champs éditables et boutons Valider / Rejeter.
4. **Tableau de bord** : coûts, taux de revue, précision de la dernière évaluation.

Exigences : états de chargement et d'erreur, accessibilité de base (étiquettes, focus, contraste), textes en français.

## 9. Confidentialité et sécurité (Loi 25)

**Règle absolue : aucun vrai document personnel dans le dépôt, ni dans les tests, ni dans les captures d'écran.** En particulier, aucune carte d'identité réelle (CNIB, permis, passeport) : le jeu de référence est **entièrement synthétique**.

- **Données synthétiques** : un script (`scripts/generate-docs`) génère des factures PDF avec des fournisseurs et des montants fictifs, puis des variantes dégradées : rotation, flou, bruit, basse résolution, document tronqué.
- **Aucun secret dans Git** : clé API et mots de passe dans `.env` (ignoré) ; `.env.example` versionné avec des valeurs factices. Ajouter un contrôle de secrets en CI (par exemple gitleaks).
- **Journaux sans contenu** : on n'écrit jamais le texte des documents ni les champs extraits dans les logs applicatifs ; seulement des identifiants et des statuts.
- **Minimisation** : durée de conservation configurable ; une commande supprime documents et extractions de plus de N jours.
- **Stockage** : fichiers sur disque local en v1, hors du dossier public ; noms de fichiers générés (UUID), jamais le nom d'origine comme chemin.
- **Validation des fichiers** : type MIME réel, taille maximale, refus des fichiers exécutables.
- **Protection de l'API** : limitation du débit sur le téléversement ; en-têtes de sécurité (helmet) ; CORS restreint.
- **Information claire** : `docs/confidentialite.md` explique quelles données sont envoyées à l'API Claude, pourquoi, et ce qui n'est pas conservé.
- **Authentification** : v1 minimale (un jeton d'API configuré, ou comptes simples avec rôle opérateur/réviseur). À documenter comme limite connue.

## 10. Évaluation de la qualité (le cœur du projet)

Sans mesure, « l'IA marche » ne veut rien dire.

### 10.1 Jeu de référence
- Dossier `eval/dataset/` : au moins **40 documents synthétiques** avec leur vérité terrain (`*.expected.json`).
- Répartition : propres (~50 %), légèrement dégradés (~30 %), très dégradés (~20 %).
- Le jeu est **versionné** et ne change pas sans note dans le journal des modifications.

### 10.2 Script d'évaluation
`npm run eval` :
1. traite chaque document avec la configuration choisie ;
2. compare chaque champ à la vérité terrain ;
3. produit un rapport (`eval/reports/AAAA-MM-JJ-<config>.md`).

### 10.3 Métriques
- **Exactitude par champ** (fournisseur, numéro, date, total…) ;
- **Documents parfaits** (tous les champs justes) ;
- **Taux envoyé en revue** ;
- **Faux positifs dangereux** : documents *validés automatiquement* avec une erreur (la métrique la plus importante) ;
- **Coût moyen par document** et **latence moyenne** ;
- **Nombre moyen d'essais**.

### 10.4 Comparaisons à faire (chacune documentée)
1. Prompt v1 contre prompt v2 (clair, avec exemples).
2. Deux modèles Claude de tailles différentes : précision contre coût.
3. Avec et sans **prétraitement** de l'image (redressement, contraste). En option : un OCR local (Tesseract) comme première passe, pour comparer à la lecture directe par Claude. L'auteur a déjà utilisé Pytesseract et EasyOCR ; ce volet relie l'ancien projet à celui-ci.
4. Seuils de confiance : combien de documents partent en revue selon le seuil.

Les résultats (même décevants) sont publiés dans `docs/evaluation.md`. **On n'écrit jamais un chiffre de précision dans le CV sans rapport d'évaluation reproductible.**

## 11. Observabilité et coûts

- Logs structurés (JSON) avec identifiant de corrélation par requête et par document.
- Chaque appel à Claude enregistre : modèle, jetons d'entrée et de sortie, coût calculé (table `PricingConfig`), latence.
- Point de terminaison `/stats` et écran de tableau de bord.
- Alerte simple : si le coût du jour dépasse un plafond configurable, les nouveaux traitements sont suspendus et un événement d'audit est écrit.
- `/health` vérifie la base de données et la disponibilité de la configuration (sans appeler l'API Claude à chaque fois).

## 12. Jalons (une issue GitHub par jalon)

Pour chaque jalon : objectif, liste de tâches, critères d'acceptation, tests. Durée indicative pour l'auteur à temps partiel : 2 à 4 semaines au total.

### J0 — Fondations et exécution 100 % Docker
- Dépôt public, monorepo, `README`, `SPEC.md`, `CLAUDE.md`, licence MIT.
- `docker-compose.yml` complet (section 3.1) : `db`, `migrate`, `api`, `worker`, `web` ; Dockerfiles en plusieurs étapes, `.dockerignore`, `.env.example`.
- Premier `GET /health` et une page d'accueil React qui affiche l'état de l'API et le mode (démo ou réel).
- Scripts `npm run lint`, `typecheck`, `test` ; exécutables aussi via `docker compose run --rm api ...`.
- CI GitHub Actions : lint, types, tests, **et construction des images Docker**.
- **Acceptation** : sur une machine propre avec seulement Docker, `docker compose up --build` démarre tous les services en `healthy` et la page d'accueil s'affiche ; la CI est verte.

### J1 — Base de données et API de documents
- Schéma Prisma, première migration, `GET /health`.
- `POST /documents` (validation du type et de la taille, SHA-256, stockage), `GET /documents`, `GET /documents/:id`.
- **Acceptation** : tests Supertest pour téléversement valide, fichier trop gros, mauvais type, doublon.

### J2 — Extraction avec Claude
- Module `ExtractionModule` : client Claude injectable (client réel et **client simulé `mock`** utilisé par défaut en démo), prompt versionné, outil `enregistrer_extraction`.
- Validation zod + nouvel essai avec l'erreur (max 2) + bascule `NEEDS_REVIEW`.
- Enregistrement de chaque tentative (jetons, coût, latence).
- **Acceptation** : tests unitaires avec un faux client (sortie valide, JSON invalide puis valide, toujours invalide, champ nul). Un test d'intégration optionnel avec la vraie API, désactivé en CI.

### J3 — File de traitement asynchrone
- Table `Job`, worker avec `SKIP LOCKED`, reprise après plantage, limite de tentatives.
- **Acceptation** : test qui lance deux workers sans double traitement ; test de reprise d'un job bloqué.

### J4 — Règles métier et confiance
- Règles de cohérence des montants, date, devise ; confiance par champ ; seuils configurables.
- **Acceptation** : tests de chaque règle ; un document incohérent part en revue, il n'est jamais corrigé automatiquement.

### J5 — Revue humaine et audit
- `GET /reviews/queue`, `POST /documents/:id/review`, historique d'audit complet.
- **Acceptation** : chaque transition de statut produit un événement d'audit ; test des transitions interdites.

### J6 — Interface React
- Écrans de la section 8, appelant l'API avec TanStack Query.
- **Acceptation** : 1 à 2 parcours Playwright (téléverser → voir le statut ; corriger un document en revue).

### J7 — Jeu de référence et évaluation
- Générateur de documents synthétiques, jeu de 40 documents, script `npm run eval`, premier rapport.
- **Acceptation** : le rapport est reproductible (même jeu, même configuration → mêmes mesures, à la variabilité du modèle près, notée).

### J8 — Comparaisons et amélioration
- Les quatre comparaisons de la section 10.4 ; un prompt v2 justifié par les erreurs observées.
- **Acceptation** : `docs/evaluation.md` avec tableau avant/après et conclusions honnêtes.

### J9 — Coûts, durcissement, finition
- Tableau de bord, plafond de coût, limitation de débit, helmet, gitleaks, suppression par durée de conservation.
- Documentation : `docs/architecture.md` (avec diagramme), `docs/confidentialite.md`, ADR pour 3 décisions (outil JSON, file dans PostgreSQL, données synthétiques).
- **Acceptation** : README avec captures d'écran (documents synthétiques seulement), instructions de démarrage testées par quelqu'un d'autre.

## 13. Définition de « terminé » (pour chaque pull request)

- [ ] L'issue est liée (`Closes #n`) et les critères d'acceptation sont cochés.
- [ ] Tests ajoutés : cas normal **et** cas refusés.
- [ ] `npm run lint`, `npm run typecheck` et `npm test` passent localement et en CI.
- [ ] `docker compose up --build` démarre toujours tout, en mode démo, sans clé API et sans étape manuelle.
- [ ] Aucune donnée personnelle ni secret dans le code, les tests ou les journaux.
- [ ] README ou doc du dossier concerné mis à jour.
- [ ] **L'auteur a relu le code et peut l'expliquer.**

## 14. Ce que l'auteur devra pouvoir expliquer en entrevue

- Pourquoi la sortie du modèle est validée même avec un outil JSON.
- Ce qu'est un faux positif dangereux et comment on le mesure.
- Pourquoi la file de traitement est dans PostgreSQL et quand ce serait insuffisant.
- Comment les coûts sont calculés et plafonnés.
- Ce qui est envoyé à l'API Claude et ce qui ne l'est pas.
- Une erreur d'extraction réelle observée, sa cause et la correction apportée.
- Les limites du prototype (voir section 15).

## 15. Limites connues (à écrire dans le README, honnêtement)

- Données synthétiques seulement : la précision sur de vrais documents n'est pas démontrée.
- Authentification minimale, stockage local, pas de chiffrement au repos en v1.
- Deux types de documents seulement.
- Pas de montée en charge testée.
- Le mode démo utilise un faux client : il montre le flux, pas la précision réelle du modèle (celle-ci est mesurée par `npm run eval` avec la vraie API).

## 16. Ce que le CV pourra dire (seulement après réalisation)

À ajouter **au fur et à mesure**, jamais avant :
- après J2 : « extraction de données structurées avec l'API Claude, validation par schéma » ;
- après J3 à J5 : « file de traitement asynchrone, validation humaine, journal d'audit » ;
- après J7 : « évaluation sur un jeu de référence de N documents synthétiques » (avec le vrai N) ;
- après J9 : « NestJS, Prisma, PostgreSQL, Docker, GitHub Actions ».

Aucun pourcentage de précision ne figure sur le CV sans rapport d'évaluation publié dans le dépôt.
