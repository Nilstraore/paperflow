# Confidentialité

Ce projet est une démonstration avec des documents inventés. N'y dépose pas de vrai document personnel. Cette page dit ce qui arriverait à un document, pour que personne n'ait à le deviner.

## Ce qui part vers l'API Claude

| Mode | Ce qui est envoyé                                                                    |
| ---- | ------------------------------------------------------------------------------------ |
| Démo | Rien. Aucun appel réseau n'est fait                                                  |
| Réel | Le fichier entier, le prompt et, au second essai, la première réponse et ses erreurs |

Le nom du fichier et le nom du réviseur ne sont pas envoyés.

Depuis le prompt v4, le modèle recopie aussi des données personnelles du client : nom, adresse, téléphone, courriel, numéro de client. Le fichier entier était déjà envoyé, mais ces données sont maintenant aussi dans la base, en clair et faciles à chercher. Le prompt interdit de recopier un numéro de carte, de compte bancaire, d'assurance sociale ou de permis ; rien ne le garantit techniquement. Avec `PROMPT_VERSION=v3`, ces informations ne sont pas demandées.

## Ce que le fournisseur garde

D'après les pages d'aide d'Anthropic consultées en décembre 2026 :

- Les entrées et les sorties de l'API sont [supprimées en 30 jours au plus](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-api-data). Il y a des exceptions, par exemple un contenu signalé pour non-respect des règles ou une obligation légale.
- Le modèle par défaut, `claude-opus-5-6`, fait partie des modèles pour lesquels une [conservation de 30 jours est obligatoire](https://support.claude.com/en/articles/15425996-data-retention-practices-for-covered-models). Une organisation qui a un accord « zéro conservation » doit choisir un autre modèle avec `CLAUDE_MODEL`.

Ces règles changent. Relis ces pages, et les conditions du compte utilisé, avant tout usage réel.

## Ce que l'application garde

| Donnée                                | Où                   | Jusqu'à                         |
| ------------------------------------- | -------------------- | ------------------------------- |
| Fichier d'origine                     | Volume `uploads`     | La suppression                  |
| Nom du fichier, taille, empreinte     | PostgreSQL           | La suppression                  |
| Réponses du modèle et champs extraits | PostgreSQL           | La suppression                  |
| Corrections, commentaire et réviseur  | PostgreSQL           | La suppression                  |
| Historique : action, auteur, date     | PostgreSQL           | Conservé, sans lien au document |
| Jeton d'accès                         | Onglet du navigateur | La fermeture de l'onglet        |

**Le nom du réviseur reste donc dans l'historique après la suppression.** C'est voulu : un historique qui s'efface ne prouve rien. Utilise un pseudonyme si c'est un problème.

Les données ne sont pas chiffrées sur le disque.

## Ce qui n'est pas journalisé

Les journaux contiennent des identifiants, des états et des durées. Ils ne contiennent ni nom de fichier, ni champ extrait, ni réponse du modèle. En production, nginx écrit l'adresse des pages sans ses paramètres, car une recherche peut contenir un nom.

## Supprimer les documents anciens

La durée est fixée par `RETENTION_DAYS`, 90 jours par défaut. Rien n'est supprimé automatiquement.

```bash
# Compter, sans rien supprimer
docker compose run --rm api npm run purge

# Supprimer définitivement
docker compose run --rm api npm run purge -- --confirm
```

Un document en attente ou en traitement n'est jamais supprimé. Les sauvegardes éventuelles de la base ne sont pas concernées.
