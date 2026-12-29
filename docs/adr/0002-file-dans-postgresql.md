# ADR 2 : file d'attente dans PostgreSQL

**État** : acceptée

## Contexte

Lire un document prend plusieurs secondes et dépend d'une API externe. Le téléversement ne peut pas attendre. Il faut donc une file, qui survit à un redémarrage et que plusieurs workers peuvent partager.

## Décision

La file est une table `Job` dans PostgreSQL. Un worker prend une ligne avec `FOR UPDATE SKIP LOCKED` : la ligne choisie est verrouillée, et les autres workers passent à la suivante sans attendre.

## Conséquences

- Aucun service de plus à installer, à surveiller et à sauvegarder.
- Le document et son traitement sont écrits dans la **même transaction**. Avec une file externe, l'un pourrait exister sans l'autre.
- Les workers interrogent la base régulièrement, même quand la file est vide.
- Un test vérifie que deux workers ne prennent jamais le même document. Le débit maximal n'a pas été mesuré.

## Autres choix étudiés

- **Redis avec BullMQ** : plus rapide et plus complet, mais un service de plus et deux sources de vérité.
- **Traiter pendant la requête** : le plus simple, mais un redémarrage perd le travail et le client attend.

À revoir si la file ralentit la base ou s'il faut des priorités.
