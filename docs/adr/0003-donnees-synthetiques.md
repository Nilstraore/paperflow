# ADR 3 : données synthétiques seulement

**État** : acceptée

## Contexte

Il faut des documents pour la démo, les tests et la mesure de qualité. De vraies factures contiennent des noms, des adresses et des montants. Une fois dans Git, elles y restent, même supprimées.

## Décision

Tous les documents du dépôt sont inventés et produits par un script. Les fournisseurs n'existent pas. Aucun document réel n'est accepté, même anonymisé.

Le script part des valeurs attendues et dessine le document. La bonne réponse est donc connue sans saisie à la main. Le même tirage redonne le même jeu, ce qui permet de comparer deux évaluations.

## Conséquences

- Le dépôt peut être public.
- Les cas difficiles sont choisis : photo penchée, montant coupé, date ambiguë, total faux.
- **La qualité sur de vrais documents n'est pas démontrée.** Un document dessiné par un script est plus régulier qu'une vraie facture. Un bon score ici est nécessaire, pas suffisant.

## Autres choix étudiés

- **Documents réels anonymisés** : plus proches de la réalité, mais une seule erreur d'anonymisation suffit à exposer quelqu'un.
- **Jeu public** : la licence et l'origine sont à vérifier, et le modèle l'a peut-être déjà vu.
