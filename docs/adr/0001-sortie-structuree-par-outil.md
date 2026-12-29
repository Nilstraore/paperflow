# ADR 1 : sortie structurée par un outil

**État** : acceptée

## Contexte

Le modèle doit rendre des champs précis, pas un texte. Une réponse mal formée ou incomplète ne doit jamais entrer dans la base comme si elle était juste.

## Décision

Le modèle reçoit un outil, `enregistrer_extraction`, dont le schéma décrit les champs. Il répond en appelant cet outil. Le schéma est produit à partir du schéma zod, et **zod valide quand même la réponse**.

Si zod refuse, un second essai part avec la liste des erreurs. Après deux refus, le document va en revue.

## Conséquences

- Un seul schéma sert à l'outil, à la validation, à l'API et à l'interface.
- Un schéma respecté ne veut pas dire que les valeurs sont justes. Les règles métier, la confiance et la revue humaine s'en occupent.
- Les modèles récents refusent qu'on les oblige à utiliser un outil. La consigne est donc dans le prompt, et une réponse sans appel d'outil compte comme un essai refusé.

## Autres choix étudiés

- **Demander du JSON dans le prompt** : simple, mais il faut extraire le JSON du texte et les erreurs de format sont plus fréquentes.
- **Format de sortie JSON de l'API** : proche de l'outil. Le cahier des charges demande un outil, et il laisse la place à d'autres outils plus tard.
