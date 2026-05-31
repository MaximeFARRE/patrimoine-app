# Plan de finalisation - Patrimoine App

Ce document decrit les chantiers restants pour finaliser la v2 de l'application de suivi de patrimoine familial.

Objectif: garder une app locale, simple a maintenir, fiable metier, et plus agreable que l'ancienne app PyQt sans recreer sa complexite.

Architecture a respecter:

```text
app/ + components/ -> features/ -> lib/domain/ -> lib/db/
```

## Phase 1 - Audit et stabilisation

But: s'assurer que l'app actuelle est saine avant d'ajouter de nouvelles fonctionnalites.

Actions:

1. Lancer les checks actuels:
   - `npm run lint`
   - `npm run test -- --run`
   - `npx tsc --noEmit`
   - `npm run build`
2. Corriger uniquement les erreurs bloquantes.
3. Faire une revue des gros fichiers:
   - `features/projections/projections-page.tsx`
   - `features/portfolio/portfolio-page.tsx`
   - `features/cashflow/cashflow-page.tsx`
4. Ne pas refactorer lourdement tout de suite. Identifier seulement:
   - logique metier presente dans l'UI;
   - composants trop gros;
   - duplication evidente;
   - types faibles ou incoherents.

Livrable: app qui build/test proprement et liste courte des dettes restantes.

## Phase 2 - Qualite des donnees

But: transformer l'onglet Donnees en vrai espace de confiance.

Actions:

1. Ajouter un domaine `features/data-quality/` ou `lib/domain/data-quality.ts`.
2. Implementer des diagnostics:
   - transactions sans categorie;
   - comptes sans institution;
   - comptes sans operation recente;
   - actifs sans prix;
   - actifs en devise etrangere sans FX;
   - imports recents;
   - mois incomplets;
   - credits sans contrat detaille.
3. Afficher ces diagnostics dans `/donnees`.
4. Reutiliser aussi les alertes dans:
   - dashboard;
   - portefeuille;
   - flux.
5. Ajouter des tests domaine pour les diagnostics.

Livrable: une page Donnees qui dit clairement quoi corriger.

## Phase 3 - Rollback import Bankin

But: rendre l'import Bankin vraiment sur.

Actions:

1. Ajouter une action serveur `rollbackImportBatchAction(batchId)`.
2. Comportement attendu:
   - supprimer les transactions liees au batch;
   - conserver ou marquer le batch comme `rolled_back`;
   - supprimer ou conserver les `import_rows` selon la strategie choisie;
   - ne pas supprimer les comptes crees s'ils ont d'autres transactions.
3. Ajouter un bouton rollback dans l'historique des imports.
4. Ajouter des tests:
   - rollback supprime les transactions du batch;
   - rollback ne touche pas les autres transactions;
   - rollback d'un batch inexistant echoue proprement.

Livrable: import manuel Bankin reversible.

## Phase 4 - Mapping categories

But: eviter de corriger les categories a la main a chaque import.

Actions:

1. Ajouter une table SQLite simple:

   ```sql
   category_mappings (
     id,
     source,
     source_category,
     source_parent_category,
     target_category,
     created_at
   )
   ```

2. Modifier le parser/import Bankin pour appliquer ces mappings.
3. Ajouter une UI minimale dans `/donnees`:
   - liste des categories detectees;
   - categorie cible;
   - bouton enregistrer mapping.
4. Ajouter des tests:
   - mapping exact;
   - fallback sur mapping automatique actuel;
   - categorie inconnue reste visible comme a corriger.

Livrable: imports Bankin progressivement plus propres.

## Phase 5 - Comptes detailles

But: rendre l'app utilisable au quotidien compte par compte.

Actions:

1. Ajouter la route:

   ```text
   app/comptes/[id]/page.tsx
   ```

2. Ajouter `features/accounts/account-detail-page.tsx`.
3. Contenu:
   - solde actuel;
   - type, institution, devise;
   - dernieres transactions;
   - evolution mensuelle du solde;
   - alertes qualite liees au compte;
   - actions simples: supprimer, puis eventuellement editer plus tard.
4. Dans la liste des comptes, rendre chaque compte cliquable.
5. Ajouter des tests domaine ou query si calcul de solde/historique.

Livrable: vraie navigation compte vers detail.

## Phase 6 - Edition basique

But: corriger facilement les donnees.

Actions:

1. Ajouter l'edition transaction:
   - date;
   - libelle;
   - categorie;
   - montant;
   - sens;
   - compte.
2. Ajouter l'edition compte:
   - nom;
   - type;
   - institution;
   - solde initial;
   - devise.
3. Garder cela simple avec des server actions.
4. Revalider:
   - `/transactions`;
   - `/comptes`;
   - `/flux`;
   - `/`;
   - `/projections`.

Livrable: l'app devient maintenable sans toucher SQLite.

## Phase 7 - Portefeuille a fiabiliser

But: eviter les faux zeros et clarifier la qualite de valorisation.

Actions:

1. Modifier le moteur portefeuille pour distinguer:
   - valeur calculable;
   - prix manquant;
   - FX manquant;
   - position sans prix recent.
2. Ne pas transformer un prix manquant en `0` silencieux.
3. Afficher `--` ou "non calculable" cote UI.
4. Ajouter des diagnostics:
   - prix manquant;
   - FX manquant;
   - prix trop ancien;
   - devise non couverte.
5. Ajouter des tests de non-regression.

Livrable: portefeuille fiable, meme avec donnees partielles.

## Phase 8 - Sync marche et Trade Republic

But: implementer la partie Python prevue, sans complexifier l'app.

Actions:

1. Creer:

   ```text
   scripts/sync_market_data.py
   ```

2. Role strict:
   - recuperer prix via `yfinance`;
   - recuperer FX si necessaire;
   - plus tard importer Trade Republic via `pytr`;
   - ecrire directement dans SQLite.
3. Ajouter un adapter cote Next:

   ```text
   lib/legacy/sync-market-data.ts
   ```

4. Ajouter un bouton dans `/donnees`:
   - "Synchroniser les cours";
   - afficher succes/erreur.
5. Ne pas ajouter FastAPI, serveur Python, ni runtime permanent.

Livrable: synchro locale a la demande.

## Phase 9 - Projections a simplifier

But: garder la puissance, mais rendre l'ecran plus lisible.

Actions:

1. Separer `features/projections/projections-page.tsx` en composants:
   - tabs;
   - KPI;
   - graphique trajectoire;
   - simulation Monte Carlo;
   - stress tests;
   - parametres;
   - formulaire credit.
2. Ne pas deplacer la logique metier hors de `lib/domain/projections.ts`.
3. Ajouter des tests pour:
   - deterministe;
   - Monte Carlo;
   - stress;
   - dette restante.

Livrable: projection maintenable et lisible.

## Phase 10 - Parite legacy ciblee

But: comparer seulement les metriques importantes, pas tout reecrire.

Metriques a verifier contre l'ancienne app:

1. Patrimoine net.
2. Liquidites.
3. Dette restante.
4. Cashflow mensuel.
5. Taux d'epargne.
6. Revenus passifs.
7. Valorisation portefeuille.
8. PnL marche / FX.
9. Projection deterministe.
10. Monte Carlo / stress.

Creer un document:

```text
docs/legacy-parity-checklist.md
```

Avec pour chaque metrique:

- source legacy;
- source v2;
- statut;
- ecart connu;
- decision.

Livrable: on sait ce qui est fidele, volontairement different, ou a corriger.

## Phase 11 - UX finale MVP

But: rendre l'app agreable pour usage famille.

Actions:

1. Harmoniser les libelles francais:
   - accents;
   - `Donnees` -> `Données` dans l'UI lorsque possible;
   - `Epargne` -> `Épargne`, `Liquidites` -> `Liquidités`, etc.
2. Verifier responsive desktop/tablette.
3. Reduire les cartes trop decoratives.
4. Garder l'UI dense, calme, operationnelle.
5. Lancer le serveur et verifier visuellement les routes:
   - `/`;
   - `/comptes`;
   - `/transactions`;
   - `/flux`;
   - `/portefeuille`;
   - `/projections`;
   - `/donnees`.

Livrable: MVP coherent visuellement.

## Phase 12 - Scopes personne et famille

But: permettre de lire le patrimoine soit pour une personne seule, soit pour la famille complete.

Actions:

1. Ajouter un scope partage:
   - `family`;
   - `person:<id>`.
2. Ajouter un selecteur de scope dans le shell de l'application.
3. Conserver le scope dans la navigation principale.
4. Filtrer les vues principales par scope:
   - dashboard;
   - comptes;
   - transactions;
   - flux;
   - portefeuille;
   - projections;
   - donnees.
5. En mode famille, agreger toutes les personnes.
6. En mode personne, filtrer par `person_id`.
7. Rattacher les nouveaux comptes a la personne active lorsque le mode personne est selectionne.
8. Garder le mode famille comme comportement par defaut pour ne pas casser les URLs existantes.
9. Ajouter des tests sur l'agregation famille vs personne.

Livrable: bascule claire entre patrimoine personnel et patrimoine familial.

## Ordre recommande

1. Stabilisation checks/build.
2. Qualite des donnees.
3. Rollback import.
4. Mapping categories.
5. Detail compte.
6. Edition compte/transaction.
7. Fiabilisation portefeuille.
8. Sync marche Python.
9. Simplification projections.
10. Parite legacy.
11. Polish UX.
12. Scopes personne/famille.

## Regle d'execution pour Codex

A chaque phase:

```text
1. lire les fichiers concernes
2. implementer uniquement la phase
3. ajouter ou adapter les tests
4. lancer npm run lint
5. lancer npm run test -- --run
6. lancer npx tsc --noEmit
7. lancer npm run build si la phase touche UI/Next
8. commit Conventional Commit
```

Chaque commit doit rester focalise sur une seule unite de travail.
