# Pilotage de la capacité d'investissement

Derniere mise a jour: 2026-07-30

## Objectif

Le dashboard rend visibles des faits financiers calcules automatiquement. Il ne definit pas de
strategie d'investissement, de niveau de risque, de reserve cible ou de recommandation personnelle.

## Definitions

La capacite d'investissement observee correspond a:

```text
revenus cashflow - depenses cashflow
```

Les transferts internes, l'epargne deplacee entre comptes et les flux de placement marques hors
cashflow sont exclus. Une capacite negative reste negative.

Les moyennes sont calculees sur les mois couverts parmi les douze derniers mois:

- revenu mensuel moyen;
- depense mensuelle moyenne;
- epargne mensuelle moyenne;
- taux d'epargne moyen.

La couverture de liquidites correspond a:

```text
liquidites actuelles / depenses mensuelles moyennes
```

Elle n'est pas calculee si aucune depense n'est disponible. Aucun seuil "bon" ou "mauvais" n'est
applique.

La regularite indique le nombre de mois avec une epargne strictement positive parmi les six
derniers mois observes.

## Comparaison trimestrielle

La comparaison oppose les trois derniers mois aux trois mois precedents. Elle n'est affichee que
si chacun des six mois contient au moins une transaction cashflow valide.

Elle presente uniquement:

- l'ecart de capacite mensuelle moyenne;
- l'evolution relative des revenus;
- l'evolution relative des depenses;
- l'ecart de taux d'epargne en points;
- le nombre de mois deficitaires.

## Historique patrimonial

Le chargement du dashboard enregistre ou met a jour un snapshot pour le scope et la periode active.
Un seul snapshot existe par mois pour la famille et pour chaque personne.

Chaque snapshot contient:

- patrimoine net;
- liquidites;
- actifs investis;
- dette;
- revenus, depenses et epargne du mois.

L'historique commence au premier snapshot reel. Aucun mois anterieur n'est reconstruit. Les mois
absents interrompent les courbes et sont signales dans l'interface.

Les snapshots font partie de la base SQLite et sont donc inclus dans les sauvegardes locales. Ils
ne sont pas ajoutes aux exports CSV comptes et transactions.

## Projections

Les projections utilisent les revenus et depenses annuels observes. Leurs hypotheses de croissance
sont corrigees de l'inflation afin d'afficher des euros constants d'aujourd'hui.

Le facteur d'epargne s'applique uniquement a une epargne positive. Un deficit projete reste
integralement pris en compte. Une surcharge manuelle d'epargne modifie le point de depart sans
desactiver les evolutions de revenus et de depenses.
