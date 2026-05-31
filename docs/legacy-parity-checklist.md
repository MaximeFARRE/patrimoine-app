# Parité Métriques Legacy vs V2

Derniere mise a jour: 2026-05-31

Ce document dresse l'état des lieux et la comparaison des 10 métriques clés calculées dans l'ancienne application PyQt/Python (V1) par rapport à la nouvelle application Next.js/TypeScript (V2).

> [!NOTE]
> L'approche générale de la V2 privilégie un calcul dynamique à la volée basé sur les transactions et les soldes de comptes en **centimes** d'euros afin d'éviter toute dérive ou imprécision liée aux nombres à virgule flottante (`float`), contrairement à la V1 qui effectuait ses calculs en euros avec des `float`.

---

## Tableau de Synthèse de Parité

| N°  | Métrique                      | Source Legacy (V1)              | Source V2                                               | Statut       | Décision / Choix d'architecture                         |
| :-- | :---------------------------- | :------------------------------ | :------------------------------------------------------ | :----------- | :------------------------------------------------------ |
| 1   | **Patrimoine net**            | `services/snapshots_compute.py` | `lib/domain/dashboard.ts`                               | `typescript` | Modèle transactionnel dynamique en centimes             |
| 2   | **Liquidités**                | `services/snapshots_compute.py` | `lib/domain/dashboard.ts`                               | `typescript` | Regroupement des comptes `checking` & `savings`         |
| 3   | **Dette restante**            | `services/snapshots_compute.py` | `lib/domain/dashboard.ts` & `lib/domain/projections.ts` | `typescript` | Soldes transactionnels (actif) + Échéancier (prévision) |
| 4   | **Cashflow mensuel**          | `services/cashflow.py`          | `lib/domain/cashflow.ts`                                | `typescript` | Centralisé dans la table unique des transactions        |
| 5   | **Taux d'épargne**            | `services/cashflow.py`          | `lib/domain/cashflow.ts`                                | `typescript` | Moyenne pondérée (total épargne / total revenus)        |
| 6   | **Revenus passifs**           | `services/cashflow.py`          | `lib/domain/cashflow.ts` & `lib/domain/portfolio.ts`    | `typescript` | Agrégation par catégorie (flux) et par type (bourse)    |
| 7   | **Valorisation portefeuille** | `services/portfolio.py`         | `lib/domain/portfolio.ts`                               | `typescript` | Calcul sécurisé avec drapeaux de diagnostic             |
| 8   | **PnL marché / FX**           | `services/portfolio.py`         | `lib/domain/portfolio.ts`                               | `typescript` | Décomposition par rapport au coût d'origine             |
| 9   | **Projection déterministe**   | `services/projections.py`       | `lib/domain/projections.ts`                             | `typescript` | Multi-buckets avec inflation et échéancier de dette     |
| 10  | **Monte Carlo / stress**      | `services/prevision_engines/*`  | `lib/domain/projections.ts`                             | `typescript` | Moteur statistique porté en TypeScript (sans Python)    |

## Portee V2 actuelle

- Les calculs s'appliquent au scope actif: famille complete ou personne selectionnee.
- Les routes principales passent par `getScopeSelectorData` et les queries filtrent avec `DataScope` lorsque le domaine porte des donnees par personne.
- Les diagnostics de qualite ne remplacent pas les metriques legacy, mais ils sont devenus une couche de controle transverse indispensable avant interpretation des chiffres.
- La synchronisation des prix/FX reste un adaptateur legacy Python (`scripts/sync_market_data.py`) appele depuis Next.js; les calculs portefeuille restent TypeScript.

---

## Analyse Détaillée des Métriques

### 1. Patrimoine net

- **Source Legacy (V1)** : `services/snapshots_compute.py` (`compute_weekly_snapshot_person`), formule :  
  `patrimoine_net = patrimoine_brut - credits_remaining`  
  Où `patrimoine_brut` est la somme des rubriques calculées séparément par des scripts ou requêtes SQL (comptes, bourse, PE, immo, entreprises).
- **Source V2** : `lib/domain/dashboard.ts` (`computeDashboardSummary`), formule :  
  `netWorthCents: [...balances.values()].reduce((total, balance) => total + balance, 0)`
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - **Précision** : V1 calcule en euros (`float` arrondi à 2 décimales), la V2 calcule en centimes (`number` entier).
  - **Architecture** : La V1 nécessite le calcul et le stockage de snapshots hebdomadaires en base (`patrimoine_snapshots_weekly`), tandis que la V2 calcule le patrimoine net dynamiquement à la volée en sommant tous les soldes des comptes (où les dettes/emprunts ont un solde négatif et les actifs un solde positif).
- **Décision** : Maintenir l'approche V2. Elle élimine la dépendance à un script de calcul périodique en tâche de fond et garantit que le patrimoine net est toujours synchronisé en temps réel avec les transactions enregistrées.

---

### 2. Liquidités

- **Source Legacy (V1)** : `services/snapshots_compute.py` (`liquidites_total = bank_cash + bourse_cash + pe_cash`).
  - `bank_cash` : Soldes des comptes de type `BANQUE` ou `LIVRET`.
  - `bourse_cash` : Liquidités non investies des comptes de courtage.
  - `pe_cash` : Liquidités en attente dans les comptes de Private Equity.
- **Source V2** : `lib/domain/dashboard.ts` (`liquidAssetsCents` : somme des balances des comptes ayant le type `checking` ou `savings`).
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - Dans la V2, le cash détenu dans les comptes de courtage (`brokerage`) n'est pas extrait pour être ajouté aux liquidités ; il reste consolidé dans la valeur totale du compte et est donc classifié sous `investedAssetsCents`.
  - La V2 simplifie la classification en s'appuyant uniquement sur le type de compte défini en base.
- **Décision** : Conserver la logique V2. Le classement des liquidités de courtage au sein des actifs investis est une pratique standard de gestion patrimoniale et évite une complexité d'extraction transactionnelle superflue.

---

---

### 3. Dette restante

- **Source Legacy (V1)** : `services/snapshots_compute.py` (`_credits_remaining_asof`), qui appelle `get_crd_a_date` de `services/credits.py` pour évaluer le capital restant dû (CRD) d'après le tableau d'amortissement théorique.
- **Source V2** :
  - Pour le Dashboard : `lib/domain/dashboard.ts` (`debtCents` : valeur absolue des soldes des comptes de type `loan`).
  - Pour les Projections : `lib/domain/projections.ts` (utilise `getRemainingDebtAtDate` de `lib/domain/credits.ts`).
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - Sur le tableau de bord (Dashboard), la V2 utilise le solde réel du compte d'emprunt (qui évolue au rythme des transactions de remboursement effectives).
  - Pour les projections futures, la V2 bascule sur le tableau d'amortissement théorique calculé à partir du taux, de la durée et de la mensualité, ce qui assure une trajectoire prévisionnelle fidèle.
- **Décision** : Valider cette approche hybride. Elle combine le meilleur des deux mondes : le suivi réel sur le dashboard et la rigueur de l'amortissement mathématique pour les simulations.

---

### 4. Cashflow mensuel

- **Source Legacy (V1)** : `services/cashflow.py` (`get_cashflow_for_scope`), combinant des requêtes sur les tables `revenus` et `depenses` avec les dividendes et intérêts calculés depuis les transactions boursières.
- **Source V2** : `lib/domain/cashflow.ts` (`computeCashflowSummary`), qui filtre et agrège toutes les transactions réelles à l'exclusion des catégories de transfert comme `Epargne` et `Flux financiers`.
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - En V1, les flux manuels de revenus et dépenses étaient isolés dans des tables dédiées (`revenus`, `depenses`).
  - En V2, toutes les opérations proviennent d'une table unique `transactions`, avec la colonne `direction` (`inflow` / `outflow`) qui détermine le signe.
  - La V2 exclut explicitement les mouvements internes (dépôts d'épargne vers d'autres comptes) pour éviter de fausser le calcul du reste à vivre et des dépenses réelles.
- **Décision** : Conserver la V2. La table unique de transactions simplifie la base de données et réduit le risque d'incohérences de saisie.

---

### 5. Taux d'épargne

- **Source Legacy (V1)** : `services/cashflow.py` (`get_person_monthly_savings_series`), calculé chaque mois :  
  `taux_epargne = epargne / revenus * 100`  
  La moyenne annuelle est la moyenne arithmétique simple de ces taux mensuels.
- **Source V2** : `lib/domain/cashflow.ts` (`computeCashflowSummary`), calculé sur la période totale :  
  `avgSavingsRate = totalSavings / totalIncome`
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - **Moyenne globale** : La V1 fait une moyenne arithmétique des pourcentages mensuels. La V2 fait un calcul pondéré par les volumes (Total épargné / Total gagné).
  - La méthode de la V2 évite qu'un mois isolé avec de très faibles revenus (par exemple 100€) et une épargne positive ne vienne biaiser exagérément le taux d'épargne annuel moyen.
- **Décision** : Conserver la formule pondérée de la V2, mathématiquement plus rigoureuse pour représenter le taux d'épargne réel d'un individu ou d'un foyer sur une période donnée.

---

### 6. Revenus passifs

- **Source Legacy (V1)** : `services/cashflow.py` (`get_passive_income_monthly_for_scope`), extrait les transactions boursières avec les types `DIVIDENDE` ou `INTERETS`.
- **Source V2** :
  - Côté Cashflow : `lib/domain/cashflow.ts` (somme des entrées sous la catégorie `'Revenus passifs'`).
  - Côté Portefeuille : `lib/domain/portfolio.ts` (somme des transactions boursières marquées du type `DIVIDENDE`).
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - La V1 reposait sur les types de transaction système. La V2 s'appuie principalement sur la catégorisation utilisateur pour les graphiques de flux, et sur les métadonnées de transaction pour le reporting du portefeuille boursier.
- **Décision** : Accepter la structure V2. Pour le long terme, prévoir une règle de catégorisation automatique lors de l'import pour taguer les transactions boursières de type `DIVIDENDE` dans la catégorie de flux `'Revenus passifs'`.

---

---

### 7. Valorisation portefeuille

- **Source Legacy (V1)** : `services/portfolio.py` (`compute_positions_v1`), calculée par :  
  `valeur = quantité * dernier_prix`  
  Si un prix est absent, le comportement historique pouvait masquer l'erreur ou forcer un fallback.
- **Source V2** : `lib/domain/portfolio.ts` (`computePortfolioPositions`), calcule de façon similaire mais intègre des drapeaux de diagnostic stricts (`isPriceMissing`, `isFxMissing`, `isPriceStale`).
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - **Sécurité** : Si le prix ou le taux de change d'une ligne est manquant, la V2 n'attribue pas la valeur `0` par défaut (ce qui faussait le calcul de la valorisation globale du portefeuille), mais lève un indicateur `isValuationCalculable = false`. La page UI affiche alors des indicateurs clairs (`--` ou "non calculable") et liste des alertes de qualité.
- **Décision** : Conserver la logique V2, qui améliore drastiquement la fiabilité et la transparence des chiffres affichés à l'utilisateur.

---

---

### 8. PnL marché / FX

- **Source Legacy (V1)** : `services/portfolio.py` (`compute_positions_v2_fx`), qui décompose le gain latent en devise cible (EUR) :
  - `fx_gain_eur = valeur_actuelle_eur - valeur_sans_effet_change`
  - `market_gain_eur = valeur_sans_effet_change - coût_total_eur`  
    Où la valeur sans effet de change est calculée avec le taux de change moyen pondéré à l'achat (`fx_avg_buy`).
- **Source V2** : `lib/domain/portfolio.ts` (`computePortfolioPositions`), formule :
  - `marketGainTargetCents = (totalValuationNative - totalCostNative) * latestFxRate`
  - `fxGainTargetCents = totalGainTargetCents - marketGainTargetCents`
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - **Calcul du taux de change moyen** : La V1 calcule un taux moyen d'achat historique (`fx_avg_buy`). La V2 simplifie la décomposition en appliquant le taux de change actuel sur le gain latent native, attribuant l'effet de change sur la plus-value boursière au marché et isolant le risque de change uniquement sur le capital d'origine.
  - La formule V2 est beaucoup plus robuste et évite les divisions par zéro ou les incohérences lorsque les taux de change historiques d'achat sont incomplets en base de données.
- **Décision** : Conserver la formule V2. Elle offre une excellente stabilité de calcul tout en séparant fidèlement la performance de l'actif sous-jacent et les fluctuations de devises sur le capital investi.

---

---

### 9. Projection déterministe

- **Source Legacy (V1)** : `services/projections.py` (`run_projection`), applique un taux de croissance unique sur l'actif brut global ou calculé par classe d'actifs.
- **Source V2** : `lib/domain/projections.ts` (`runDeterministicProjection`), simule l'évolution de chaque classe d'actifs (Liquidités, Bourse, Immobilier, PE, Entreprises, Crypto) individuellement en fonction de son rendement attendu, de l'inflation mensuelle et de la répartition de l'épargne.
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - La V2 modélise fidèlement la réduction de la dette via l'intégration d'un véritable échéancier d'amortissement de crédit (`debtsSchedule`) par mois, tandis que la V1 reposait sur une dette fixe ou un remboursement approximatif linéaire.
- **Décision** : Conserver la V2. La finesse de la simulation multi-classes combinée à la décroissance exacte des prêts rend les prévisions infiniment plus fiables pour préparer un objectif de liberté financière (FIRE).

---

### 10. Monte Carlo / stress

- **Source Legacy (V1)** : `services/prevision_engines/monte_carlo_engine.py` et `stress_engine.py`. Elles utilisaient NumPy pour générer des nombres aléatoires selon une distribution normale multivariée corrélée (décomposition de Cholesky).
- **Source V2** : `lib/domain/projections.ts` (`runMonteCarloSimulation` et `runStressProjection`).
- **Statut** : `typescript` (portage complet terminé)
- **Écart connu** :
  - **Performance** : La V2 effectue l'intégralité du calcul statistique côté client (JavaScript compilé), éliminant le besoin de démarrer un processus Python ou un service tiers.
  - Les algorithmes statistiques (décomposition matricielle de Cholesky, transformation de Box-Muller pour les tirages normaux) ont été portés directement en TypeScript avec une totale fidélité mathématique par rapport à l'implémentation originale en Python.
- **Décision** : Conserver la V2. Elle préserve les fonctionnalités avancées de simulation probabiliste et de stress-tests (krach boursier, baisse immobilière, chômage) en garantissant un fonctionnement 100% local, rapide et sans dépendance à Python en production.

---

## Controle qualite associe

La V1 produisait certaines alertes de facon implicite ou dispersee. La V2 centralise ces controles dans `lib/domain/data-quality.ts`.

| Controle V2                    | Impact metrique                           |
| ------------------------------ | ----------------------------------------- |
| Transactions sans categorie    | Cashflow, taux d'epargne, revenus passifs |
| Comptes sans operation recente | Patrimoine net, liquidites, dette         |
| Actifs sans prix               | Valorisation portefeuille, allocation     |
| Prix de marche anciens         | Valorisation portefeuille, PnL            |
| Taux FX manquants              | Valorisation portefeuille, PnL FX         |
| Historique cashflow incomplet  | Cashflow, taux d'epargne, projections     |
| Credits sans contrat detaille  | Dette restante, projections               |
| Imports absents ou anciens     | Fraicheur globale des donnees             |

Ces alertes doivent etre traitees comme des preconditions de confiance: un chiffre peut etre calculable tout en etant moins fiable si une alerte de qualite le concerne.

## Tests de reference V2

Les tests de domaine et services couvrent actuellement:

- `lib/domain/dashboard.test.ts`
- `lib/domain/cashflow.test.ts`
- `lib/domain/data-quality.test.ts`
- `lib/domain/portfolio.test.ts`
- `lib/domain/projections.test.ts`
- `features/imports/bankin-parser.test.ts`
- `features/imports/bankin-import-service.test.ts`
- `features/accounts/actions.test.ts`
- `features/accounts/queries.test.ts`
- `features/imports/actions.test.ts`
- `features/imports/queries.test.ts`
- `features/scope/queries.test.ts`
- `features/transactions/actions.test.ts`

Prochaines zones a renforcer:

- queries portefeuille;
- queries/actions projections;
- workflows UI d'import et rollback si un outil e2e est ajoute.
