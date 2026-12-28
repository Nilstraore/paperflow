# CLAUDE.md — Règles de travail pour Claude Code

Projet : **Paperflow**. Lis d'abord `SPEC.md` en entier. Ce fichier dit comment tu dois travailler.

## Rôle
Tu es l'assistant de développement de l'auteur. **L'auteur dirige et reste responsable du code.** Il veut apprendre Node.js, TypeScript côté serveur, NestJS, Prisma et PostgreSQL. Tu dois donc expliquer, pas seulement produire.

## Façon de travailler
1. **Un jalon à la fois**, dans l'ordre de `SPEC.md` (section 12). Ne commence pas le jalon suivant sans accord.
2. **Avant de coder**, résume en quelques lignes ce que tu vas faire, les fichiers touchés et les choix possibles. Attends la validation de l'auteur pour les choix importants (bibliothèque, structure, schéma de base de données).
3. **Petites étapes** : une tâche = une branche `feature/<n>-<nom>`, créée depuis `dev`. Commits courts, au format Conventional Commits en français : `feat(extraction): ajouter la validation zod`. Types : feat, fix, docs, test, refactor, ci, chore.
4. **Tests d'abord quand c'est possible** : écris le test qui échoue, puis le code. Pour chaque fonctionnalité : cas normal, cas refusé (données invalides, droits, fichier trop gros), cas limite.
5. **Après chaque tâche**, exécute `npm run lint`, `npm run typecheck`, `npm test` (et le démarrage Docker) et montre le résultat réel. N'annonce jamais « ça marche » sans l'avoir exécuté.
6. **Explique ton code** : à la fin de chaque tâche, écris « Ce que tu dois comprendre » avec 3 à 5 points (concepts Node/NestJS/Prisma utilisés, pièges, alternatives écartées).
7. **Ne fusionne rien toi-même.** Prépare la pull request avec la description (objectif, changements, tests, `Closes #n`) ; l'auteur relit et fusionne.

## Exécution locale : tout dans Docker
- Le projet doit toujours démarrer avec `docker compose up --build`, **sans installer Node.js ni PostgreSQL** sur la machine, et **sans clé API** (mode démo `LLM_MODE=mock`).
- Après chaque jalon, vérifie ce démarrage réel (`docker compose up --build`, `docker compose ps`) et montre le résultat. Si tu ne peux pas exécuter Docker dans ton environnement, dis-le clairement et indique ce qui reste à vérifier par l'auteur.
- Dockerfiles en plusieurs étapes, utilisateur non root, `.dockerignore`, `healthcheck` sur chaque service ; aucun secret copié dans une image.
- Les tests doivent pouvoir s'exécuter via `docker compose run --rm api npm test`.
- Ne casse jamais le mode démo : toute nouvelle fonctionnalité qui appelle Claude doit aussi fonctionner avec le faux client.

## Règles de sécurité et de confidentialité (non négociables)
- **Aucun vrai document personnel** dans le dépôt, les tests ou les exemples. Aucune pièce d'identité réelle. Tout est synthétique.
- **Aucun secret dans Git.** Clés dans `.env` (ignoré) ; `.env.example` avec des valeurs factices.
- **Ne journalise jamais** le contenu des documents ni les champs extraits ; seulement des identifiants et des statuts.
- Toute entrée externe est validée côté serveur (zod ou `class-validator`) ; type MIME réel et taille vérifiés.
- La sortie de Claude est **toujours** validée par schéma avant d'être utilisée ; en cas de doute, statut `NEEDS_REVIEW`, jamais de correction silencieuse.

## Conventions de code
- TypeScript en mode strict, pas de `any` sans commentaire justifiant.
- Docblocks sur chaque classe et chaque méthode publique : ce que ça fait, paramètres, retour, erreurs possibles.
- Dépendances injectées (client Claude, horloge, stockage) pour pouvoir les remplacer dans les tests. **Les tests n'appellent jamais la vraie API Claude** ; un test d'intégration optionnel est marqué et désactivé en CI.
- Le nom du modèle, les prix et les seuils viennent de la configuration, pas du code. Vérifie dans la documentation officielle les noms de modèles et les paramètres actuels de l'API avant de les utiliser ; ne les suppose pas de mémoire.
- Messages d'erreur utiles, sans fuite d'informations sensibles.
- Style : Prettier et ESLint ; pas de reformatage de fichiers sans rapport avec la tâche.

## Intégration avec l'API Claude
- Utilise `@anthropic-ai/sdk`. Lecture de PDF et d'images par les blocs de contenu prévus.
- Sorties structurées via un **outil (tool use)** dont le schéma décrit les champs ; valide ensuite avec zod.
- Enregistre pour chaque appel : modèle, version du prompt, jetons d'entrée et de sortie, coût, latence, tentative.
- Gère les erreurs de l'API (limite de débit, erreurs temporaires) avec nouvel essai à délai croissant, plafonné.
- Les prompts sont des fichiers versionnés (`promptVersion`), jamais des chaînes éparpillées.

## Honnêteté
- Si une exigence est ambiguë ou si tu hésites, **pose la question** plutôt que de deviner.
- Signale les limites, les risques et les choses non testées. Ne cache pas un échec.
- Ne rédige aucun chiffre de performance dans la documentation sans rapport d'évaluation reproductible.

## Ce que tu ne dois pas faire
- Ajouter des fonctionnalités hors du jalon en cours.
- Introduire une nouvelle technologie (Redis, Kafka, etc.) sans en discuter : le choix par défaut est simple et éprouvé.
- Réécrire de gros morceaux de code sans l'accord de l'auteur.
- Télécharger ou inclure des documents réels, ou des données trouvées sur Internet, dans le jeu de référence.

## Démarrage de session
Au début de chaque session : lis `SPEC.md` et ce fichier, indique quel jalon est en cours, liste l'état des issues, puis propose la prochaine petite tâche.
