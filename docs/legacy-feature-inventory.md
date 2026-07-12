# Inventaire des features legacy

Derniere mise a jour: 2026-07-12

Ce document liste les fonctionnalites observees dans l'ancien projet PyQt/Python `portfolio-tracker` et leur couverture dans l'application actuelle Next.js `patrimoine-app`.

Projet legacy inspecte:

```text
/Users/macbook/Documents/Projet perso/portfolio-tracker
```

## Legende

- ✅ implemente dans l'app actuelle.
- 🟡 partiellement implemente, implemente autrement, ou present sans toute la profondeur legacy.
- ❌ non implemente dans l'app actuelle.

## Sources inspectees

- `README.md`
- `docs/ARCHITECTURE.md`
- `docs/SOURCE_DE_VERITE.md`
- `db/schema.sql`
- `db/migrations/*.sql`
- `qt_ui/main_window.py`
- `qt_ui/pages/*.py`
- `qt_ui/pages/_*.py`
- `qt_ui/panels/*.py`
- `services/*.py`
- `services/prevision_engines/*.py`
- `tests/test_*.py`

## Plateforme, shell et donnees locales

| Statut | Feature legacy                                                                        | Couverture actuelle                                                                                                                                    | Sources legacy                                              |
| ------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| ✅     | Application locale avec base SQLite                                                   | App Next.js locale avec `data/patrimoine.db`.                                                                                                          | `README.md`, `services/db.py`                               |
| 🟡     | Application desktop PyQt lancee par `python main.py`                                  | App web locale Next.js; wrapper `patrimoine.command` et boilerplate Tauri existent mais pas equivalent natif complet.                                  | `main.py`, `qt_ui/main_window.py`                           |
| ❌     | Replica distante optionnelle Turso/libsql                                             | Non implemente; l'app actuelle reste strictement locale-first.                                                                                         | `README.md`, `services/db.py`                               |
| ❌     | Backups automatiques de base a la fermeture                                           | Non implemente dans l'app actuelle.                                                                                                                    | `main.py`, `qt_ui/pages/settings_page.py`                   |
| 🟡     | Gestion UI des backups: creer maintenant, ouvrir dossier, exporter vers un chemin     | Creation/restauration locales et exports CSV comptes/transactions disponibles dans `/parametres?tab=donnees`; choix d'un chemin custom non implemente. | `qt_ui/pages/settings_page.py`                              |
| ❌     | Page Parametres avec chemins app, logs, DB, preferences runtime                       | Non implemente.                                                                                                                                        | `qt_ui/pages/settings_page.py`                              |
| ❌     | Preferences UI: devise par defaut, theme, delai rebuild auto, nombre de backups       | Non implemente.                                                                                                                                        | `qt_ui/pages/settings_page.py`                              |
| ❌     | Ouverture du dossier logs depuis l'UI                                                 | Non implemente.                                                                                                                                        | `qt_ui/pages/settings_page.py`                              |
| ✅     | Recherche globale multi-objets dans le shell                                          | Disponible via le formulaire global et la route `/recherche`.                                                                                          | `qt_ui/main_window.py`, `services/global_search_service.py` |
| ✅     | Navigation par grands domaines produit                                                | Remplacee par navigation Next.js: vue d'ensemble, comptes, transactions, flux, portefeuille, actifs prives, projections, parametres.                   | `qt_ui/main_window.py`                                      |
| ✅     | Vue famille et vues personnes                                                         | Selecteur `Famille` / personne via `scope`.                                                                                                            | `qt_ui/main_window.py`, `qt_ui/pages/personnes_page.py`     |
| ❌     | Rebuild automatique des snapshots au demarrage                                        | Non implemente; la V2 calcule surtout dynamiquement a la lecture.                                                                                      | `qt_ui/main_window.py`, `services/snapshots_rebuild.py`     |
| ❌     | Widgets Qt reutilisables: table editable/searchable, filtres avances, delegates combo | Non applicable tel quel; certains equivalents existent via UI React, mais pas la meme capacite generique.                                              | `qt_ui/widgets/data_table.py`                               |
| ❌     | Animations Qt, skeleton handlers et overlays de chargement                            | Non implemente de facon equivalente.                                                                                                                   | `qt_ui/components/*`, `qt_ui/widgets/loading_overlay.py`    |

## Personnes, comptes et transactions

| Statut | Feature legacy                                                                      | Couverture actuelle                                                                               | Sources legacy                                                      |
| ------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 🟡     | Gestion des personnes dans une page dediee                                          | Les personnes existent et servent au scope, mais pas de CRUD personne complet dans l'UI actuelle. | `qt_ui/pages/personnes_page.py`, `services/repositories.py`         |
| ✅     | Liste des comptes par personne                                                      | Liste comptes avec scope personne/famille.                                                        | `qt_ui/pages/personnes_page.py`, `services/repositories.py`         |
| ✅     | Creation de comptes                                                                 | CRUD comptes disponible.                                                                          | `qt_ui/panels/ajout_compte_panel.py`, `services/repositories.py`    |
| ✅     | Edition de comptes                                                                  | Edition disponible.                                                                               | `services/repositories.py`                                          |
| ✅     | Suppression de comptes                                                              | Suppression disponible.                                                                           | `qt_ui/panels/compte_generic_panel.py`, `services/repositories.py`  |
| 🟡     | Onglets comptes dynamiques par type de compte                                       | La V2 a une liste et un detail compte generique, mais pas un panel specialise par type.           | `qt_ui/pages/personnes_page.py`                                     |
| 🟡     | Detail compte bancaire                                                              | Detail compte generique disponible, sans panel banque specialise complet.                         | `qt_ui/panels/compte_banque_panel.py`                               |
| 🟡     | Detail compte bourse                                                                | Portefeuille global et detail compte existent, mais pas panel compte bourse equivalent complet.   | `qt_ui/panels/compte_bourse_panel.py`                               |
| 🟡     | Detail compte credit                                                                | Contrats credits dans projections et comptes loan, mais pas panel credit complet par compte.      | `qt_ui/panels/compte_credit_panel.py`                               |
| ❌     | Comptes conteneurs et sous-comptes bancaires                                        | Non implemente.                                                                                   | `services/repositories.py`, `bank_subaccounts`                      |
| ✅     | Liste de transactions avec filtres                                                  | Transactions filtrables par recherche, compte et direction.                                       | `services/repositories.py`                                          |
| ✅     | Creation de transactions manuelles                                                  | Disponible.                                                                                       | `qt_ui/panels/saisie_panel.py`, `services/repositories.py`          |
| ✅     | Edition de transactions                                                             | Disponible.                                                                                       | `services/repositories.py`, `tests/test_transactions_management.py` |
| ✅     | Suppression de transactions                                                         | Disponible.                                                                                       | `services/repositories.py`                                          |
| ❌     | Masquer/restaurer une transaction sans hard delete                                  | Non implemente.                                                                                   | `services/repositories.py`                                          |
| ❌     | Marquer une transaction comme transfert interne                                     | Non implemente comme action dediee; certains flux sont exclus par categorie.                      | `services/repositories.py`                                          |
| ❌     | Hard delete / restore separes                                                       | Non implemente.                                                                                   | `services/repositories.py`                                          |
| ❌     | Resynchronisation automatique des tables revenus/depenses apres modification Bankin | Non applicable: la V2 utilise une table `transactions` unique.                                    | `services/repositories.py`                                          |

## Dashboard, snapshots et qualite

| Statut | Feature legacy                                 | Couverture actuelle                                                                             | Sources legacy                                                           |
| ------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| ✅     | Dashboard patrimoine net                       | Disponible sur `/`.                                                                             | `qt_ui/panels/vue_ensemble_panel.py`, `services/vue_ensemble_metrics.py` |
| ✅     | Allocation patrimoniale                        | Disponible.                                                                                     | `services/vue_ensemble_metrics.py`                                       |
| ✅     | Liquidites                                     | Disponible dans dashboard et comptes; detail legacy plus riche absent.                          | `services/liquidites.py`                                                 |
| ✅     | Dette restante                                 | Disponible via comptes loan et projections.                                                     | `services/credits.py`, `services/snapshots_compute.py`                   |
| 🟡     | Evolution weekly du patrimoine net             | La V2 affiche des indicateurs et graphiques, mais ne maintient pas les snapshots weekly legacy. | `services/snapshots*.py`                                                 |
| ❌     | Snapshots hebdomadaires stockes par personne   | Non implemente; calcul dynamique privilegie.                                                    | `patrimoine_snapshots_weekly`, `services/snapshots_compute.py`           |
| ❌     | Snapshots hebdomadaires famille consolides     | Non implemente.                                                                                 | `patrimoine_snapshots_family_weekly`, `services/family_snapshots.py`     |
| ❌     | Rebuild snapshots 90 jours                     | Non implemente.                                                                                 | `qt_ui/panels/vue_ensemble_panel.py`                                     |
| ❌     | Rebuild complet depuis la premiere transaction | Non implemente.                                                                                 | `qt_ui/panels/vue_ensemble_panel.py`                                     |
| ❌     | Rebuild famille weekly                         | Non implemente.                                                                                 | `qt_ui/pages/famille_page.py`                                            |
| ❌     | Watermarks de rebuild                          | Non implemente.                                                                                 | `rebuild_watermarks`, `services/snapshots_rebuild.py`                    |
| ❌     | Classements famille par personne               | Non implemente.                                                                                 | `qt_ui/pages/famille_page.py`, `services/family_dashboard.py`            |
| 🟡     | Diagnostics data health                        | La V2 a un score qualite transversal, mais pas les diagnostics weekly/snapshot legacy.          | `qt_ui/pages/famille_page.py`, `services/diagnostics_global.py`          |
| ✅     | Alertes prix manquants                         | Disponible via qualite donnees et portefeuille.                                                 | `services/diagnostics.py`, `services/bourse_analytics.py`                |
| ✅     | Alertes FX manquants                           | Disponible via qualite donnees et portefeuille.                                                 | `services/fx.py`, `services/bourse_analytics.py`                         |
| 🟡     | Alertes couverture/historique incomplet        | La V2 detecte l'historique cashflow incomplet, pas la couverture weekly legacy.                 | `services/diagnostics_global.py`                                         |

## Flux, revenus, depenses et epargne

| Statut | Feature legacy                                    | Couverture actuelle                                                              | Sources legacy                                                      |
| ------ | ------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ✅     | Synthese revenus / depenses / epargne             | Disponible sur `/flux`.                                                          | `services/cashflow.py`                                              |
| ✅     | Taux d'epargne                                    | Disponible.                                                                      | `qt_ui/panels/taux_epargne_panel.py`, `services/cashflow.py`        |
| 🟡     | Series mensuelles 24 mois                         | La V2 calcule le cashflow, mais le choix de periode UI reste a finaliser.        | `services/cashflow.py`                                              |
| ✅     | Revenus passifs                                   | Disponible par categorie et portefeuille.                                        | `services/cashflow.py`, `services/revenus_repository.py`            |
| 🟡     | Sankey cashflow                                   | Un Sankey/flow equivalent existe, mais moins riche que la version Plotly legacy. | `qt_ui/panels/sankey_panel.py`, `services/sankey.py`                |
| 🟡     | Flux famille global                               | La V2 couvre scope famille; pas le panel V1 exact.                               | `qt_ui/pages/famille_page.py`, `services/cashflow.py`               |
| ❌     | Saisie revenus mensuels dans table dediee         | Non implemente; remplace par transactions.                                       | `qt_ui/panels/revenus_panel.py`, `revenus`                          |
| ❌     | Saisie depenses mensuelles dans table dediee      | Non implemente; remplace par transactions.                                       | `qt_ui/panels/depenses_panel.py`, `depenses`                        |
| ❌     | Annuler la derniere saisie revenu/depense         | Non implemente.                                                                  | `qt_ui/panels/revenus_panel.py`, `qt_ui/panels/depenses_panel.py`   |
| 🟡     | Charts repartition revenus/depenses par categorie | Disponible de facon plus simple sur `/flux`.                                     | `qt_ui/panels/revenus_panel.py`, `qt_ui/panels/depenses_panel.py`   |
| 🟡     | Historique mensuel revenus/depenses separes       | Disponible sous forme cashflow consolide, pas deux panels separes.               | `services/revenus_repository.py`, `services/depenses_repository.py` |

## Imports, mapping et sources externes

| Statut | Feature legacy                                  | Couverture actuelle                                                                               | Sources legacy                                               |
| ------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| ✅     | Import Bankin CSV                               | Disponible avec preview/import.                                                                   | `qt_ui/pages/_import_panels.py`, `services/imports.py`       |
| ✅     | Historique des imports                          | Disponible dans `/parametres?tab=donnees`.                                                        | `qt_ui/pages/import_page.py`, `services/import_history.py`   |
| ✅     | Rollback d'un batch d'import                    | Disponible.                                                                                       | `services/import_history.py`, `tests/test_import_history.py` |
| ✅     | Dedoublonnage import                            | Disponible par empreinte normalisee.                                                              | `services/imports.py`                                        |
| ✅     | Mapping categories Bankin                       | Disponible via `category_mappings`.                                                               | `services/imports.py`                                        |
| ❌     | Import CSV depenses vers table dediee           | Non implemente; modele V2 transactionnel unique.                                                  | `qt_ui/pages/_import_panels.py`, `services/imports.py`       |
| ❌     | Import CSV revenus vers table dediee            | Non implemente; modele V2 transactionnel unique.                                                  | `services/imports.py`                                        |
| 🟡     | Import Trade Republic via `pytr` avec login 2FA | Integration locale presente, mais dependante de `pytr`, du 2FA et d'une validation environnement. | `qt_ui/pages/_tr_panel.py`, `services/tr_import.py`          |
| 🟡     | Sauvegarde telephone Trade Republic             | Session/credentials geres par l'adaptateur local; durabilite a valider.                           | `services/tr_import.py`                                      |
| 🟡     | Gestion cookie WAF Trade Republic               | Champ WAF expose dans l'UI de connexion Trade Republic.                                           | `qt_ui/pages/_tr_panel.py`                                   |
| ❌     | Mise a jour `pytr` depuis l'UI                  | Non implemente.                                                                                   | `qt_ui/pages/_tr_panel.py`                                   |
| ✅     | Reset credentials Trade Republic                | Disponible via l'UI Trade Republic.                                                               | `services/tr_import.py`                                      |
| 🟡     | Export Trade Republic depuis l'UI               | Synchronisation `pytr` presente; export brut utilisateur a confirmer selon le flux.               | `services/tr_import.py`                                      |
| ✅     | Import d'un CSV Trade Republic deja exporte     | Disponible avec preview, mapping d'actifs et dedoublonnage.                                       | `services/tr_import.py`                                      |
| 🟡     | Prediction/mapping de tickers Trade Republic    | Mapping d'actifs/custom assets disponible; resolution ISIN externe avancee non portee.            | `services/tr_import.py`                                      |
| ❌     | Alias import vers actif canonique               | Non implemente comme table dediee.                                                                | `asset_import_aliases`, `services/import_aliases_service.py` |
| ❌     | Preview live de ticker avant import/creation    | Non implemente.                                                                                   | `services/ticker_preview_service.py`                         |
| ❌     | Resolution ISIN via OpenFIGI/cache              | Non implemente.                                                                                   | `services/isin_resolver.py`, `isin_ticker_cache`             |
| 🟡     | Sync prix et FX via Python/yfinance             | Partiel: bouton de sync marche via adaptateur legacy Python; pas toute la chaine V1.              | `services/market_history.py`, `scripts/sync_market_data.py`  |

## Portefeuille, actifs cotes et analytics

| Statut | Feature legacy                                       | Couverture actuelle                                                                               | Sources legacy                                             |
| ------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| ✅     | Creation d'actifs                                    | Disponible.                                                                                       | `services/repositories.py`, `qt_ui/panels/saisie_panel.py` |
| 🟡     | Edition d'actifs                                     | La V2 permet prix/FX/operations; edition metadata actif complete a verifier/renforcer.            | `qt_ui/panels/edit_asset_dialog.py`                        |
| ✅     | Operations boursieres achat / vente / dividende      | Disponible.                                                                                       | `qt_ui/panels/saisie_panel.py`, `services/repositories.py` |
| ✅     | Positions portefeuille                               | Disponible.                                                                                       | `services/portfolio.py`, `services/bourse_analytics.py`    |
| ✅     | Valorisation avec prix et FX                         | Disponible avec diagnostics.                                                                      | `services/portfolio.py`, `services/fx.py`                  |
| ✅     | PnL marche / FX                                      | Disponible.                                                                                       | `services/bourse_analytics.py`                             |
| ✅     | Revenus passifs / dividendes                         | Disponible.                                                                                       | `services/bourse_analytics.py`                             |
| 🟡     | Cash broker as-of                                    | Partiellement couvert par solde de compte et transactions, pas avec le meme calcul legacy.        | `services/bourse_analytics.py`                             |
| ❌     | Historique weekly des prix par actif                 | Non implemente comme table weekly dediee.                                                         | `asset_prices_weekly`, `services/market_history.py`        |
| ❌     | Historique weekly FX                                 | Non implemente comme table weekly dediee.                                                         | `fx_rates_weekly`, `services/market_history.py`            |
| 🟡     | Performance globale portefeuille, YTD, 12 mois, CAGR | La V2 affiche PnL/valorisation; les metriques avancees de performance ne sont pas toutes portees. | `services/bourse_analytics.py`                             |
| ❌     | Sharpe ratio                                         | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | Volatilite annualisee                                | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | Max drawdown                                         | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | Beta vs benchmark                                    | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | Matrice de correlation / top correlations            | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | Contribution au risque                               | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | VaR / Expected Shortfall                             | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | Frontiere efficiente avec contraintes                | Non implemente.                                                                                   | `services/efficient_frontier.py`                           |
| ❌     | Presets frontiere efficiente                         | Non implemente.                                                                                   | `services/efficient_frontier.py`                           |
| ❌     | Comparaison a un benchmark                           | Non implemente.                                                                                   | `services/bourse_advanced_analytics.py`                    |
| ❌     | Backtest portefeuille courant                        | Non implemente.                                                                                   | `services/portfolio_backtest_service.py`                   |
| ❌     | Simulation allocation amelioree                      | Non implemente.                                                                                   | `services/portfolio_backtest_service.py`                   |
| 🟡     | Diagnostics portefeuille non calculable              | Disponible pour prix/FX manquants, mais moins etendu que V1.                                      | `services/bourse_analytics.py`, `docs/SOURCE_DE_VERITE.md` |

## Credits

| Statut | Feature legacy                                                 | Couverture actuelle                                                              | Sources legacy                                               |
| ------ | -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| ✅     | Compte de type credit / loan                                   | Disponible.                                                                      | `accounts`, `services/credits.py`                            |
| ✅     | Contrat de credit: capital, taux, duree, date debut, assurance | Disponible dans projections.                                                     | `qt_ui/panels/compte_credit_panel.py`, `services/credits.py` |
| ✅     | Echeancier d'amortissement calcule                             | Disponible via domaine projections/credits.                                      | `services/credits.py`                                        |
| 🟡     | CRUD credit complet dans un panel dedie                        | Partiel: actions de sauvegarde/suppression credit, pas panel complet equivalent. | `qt_ui/panels/credits_overview_panel.py`                     |
| 🟡     | Tableau d'amortissement affiche                                | Partiel dans projections; pas vue credit detaillee equivalente.                  | `qt_ui/panels/compte_credit_panel.py`                        |
| 🟡     | Graph CRD                                                      | Partiel selon projections; pas panel credit dedie.                               | `qt_ui/panels/compte_credit_panel.py`                        |
| ❌     | Cout mensuel reel via transactions Bankin/payeur               | Non implemente.                                                                  | `services/credits.py`                                        |
| ❌     | Association compte credit -> compte bancaire payeur            | Non implemente comme relation dediee.                                            | `services/credits.py`                                        |
| ❌     | Credits differe/deferred loans                                 | Non implemente explicitement.                                                    | `README.md`, `services/credits.py`                           |
| 🟡     | Progression de remboursement                                   | Partiel via projections/dette, pas KPI credit dedie.                             | `qt_ui/panels/credits_overview_panel.py`                     |

## Immobilier, entreprises et private equity

| Statut | Feature legacy                             | Couverture actuelle                                                    | Sources legacy                                       |
| ------ | ------------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------- |
| ❌     | Biens immobiliers dedies                   | Non implemente comme domaine dedie.                                    | `qt_ui/panels/immobilier_panel.py`, `immobiliers`    |
| ❌     | Creation/modification de biens immobiliers | Non implemente.                                                        | `services/immobilier_repository.py`                  |
| ❌     | Quote-parts immobilieres par personne      | Non implemente.                                                        | `immobilier_shares`                                  |
| ❌     | Historique de valorisation immobilier      | Non implemente.                                                        | `immobilier_history`                                 |
| ❌     | Entreprises dediees                        | Non implemente comme domaine dedie.                                    | `qt_ui/panels/entreprises_panel.py`, `enterprises`   |
| ❌     | Creation/modification d'entreprises        | Non implemente.                                                        | `services/entreprises_repository.py`                 |
| ❌     | Quote-parts entreprises par personne       | Non implemente.                                                        | `enterprise_shares`                                  |
| ❌     | Historique de valorisation entreprises     | Non implemente.                                                        | `enterprise_history`                                 |
| 🟡     | Actifs private equity generiques           | Partiel: `asset_type` accepte private equity, mais pas workflow dedie. | `assets`, `services/private_equity.py`               |
| ❌     | Projets private equity                     | Non implemente.                                                        | `pe_projects`                                        |
| ❌     | Transactions PE par projet                 | Non implemente.                                                        | `pe_transactions`                                    |
| ❌     | Cash PE par plateforme                     | Non implemente.                                                        | `pe_cash_transactions`, `services/private_equity.py` |
| ❌     | Statut projet PE / sortie                  | Non implemente.                                                        | `services/private_equity_repository.py`              |
| ❌     | Suppression d'operation PE                 | Non implemente.                                                        | `qt_ui/panels/private_equity_panel.py`               |

## Objectifs, projections et scenarios

| Statut | Feature legacy                                     | Couverture actuelle                                                       | Sources legacy                                                                  |
| ------ | -------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ✅     | Projection deterministe                            | Disponible.                                                               | `services/projections.py`, `services/prevision_engines/deterministic_engine.py` |
| ✅     | Monte Carlo                                        | Disponible.                                                               | `services/prevision_engines/monte_carlo_engine.py`                              |
| ✅     | Stress tests                                       | Disponible.                                                               | `services/prevision_engines/stress_engine.py`                                   |
| ✅     | Presets pessimiste / realiste / optimiste          | Disponible et sauvegardable.                                              | `simulation_preset_settings`, `services/simulation_presets_repository.py`       |
| 🟡     | Comparaison des 3 scenarios                        | Partiel: presets et simulations existent, comparaison dediee a renforcer. | `qt_ui/panels/prevision_avancee_panel.py`                                       |
| ✅     | FIRE target / multiple FIRE                        | Disponible.                                                               | `services/projections.py`                                                       |
| 🟡     | Rendements par classe d'actifs                     | Disponible dans projections, mais classes V2 plus simplifiees que legacy. | `services/projections.py`, `simulation_preset_settings`                         |
| ✅     | Inflation, croissance revenus, croissance depenses | Disponible.                                                               | `services/projections.py`                                                       |
| 🟡     | Epargne mensuelle override / facteur d'epargne     | Partiel selon parametres de projection.                                   | `services/projections.py`                                                       |
| ✅     | Objectifs financiers CRUD                          | Disponible dans l'onglet objectifs des projections.                       | `financial_goals`, `services/goals_projection_repository.py`                    |
| ✅     | Montant mensuel requis pour atteindre un objectif  | Disponible via le calcul de progression objectif.                         | `services/goals_projection_repository.py`                                       |
| ✅     | Marquer un objectif comme atteint                  | Disponible via le statut de l'objectif.                                   | `qt_ui/pages/goals_projection_page.py`                                          |
| ✅     | Scenarios sauvegardes create/load/default/delete   | Disponible via `projection_scenarios` dans les projections.               | `projection_scenarios`, `services/goals_projection_repository.py`               |
| ❌     | Jalons natifs / niveaux de patrimoine              | Non implemente.                                                           | `services/native_milestones.py`, `qt_ui/pages/goals_projection_page.py`         |
| ❌     | Exclusion residence principale dans projection     | Non implemente.                                                           | `projection_scenarios.exclude_primary_residence`, `services/projections.py`     |
| ✅     | Credits integres aux projections                   | Disponible.                                                               | `services/projections.py`, `services/credits.py`                                |
| ❌     | Facade de routage entre deux moteurs projection    | Non necessaire: V2 a un moteur TypeScript unifie.                         | `services/projection_service.py`                                                |

## Exports et reporting

| Statut | Feature legacy                                | Couverture actuelle | Sources legacy                        |
| ------ | --------------------------------------------- | ------------------- | ------------------------------------- |
| ❌     | Export PDF resume patrimoine                  | Non implemente.     | `services/pdf_export.py`              |
| ❌     | Rapport imprimable                            | Non implemente.     | `README.md`, `services/pdf_export.py` |
| ❌     | Export custom de backup vers un chemin choisi | Non implemente.     | `qt_ui/pages/settings_page.py`        |

## Technique, tests et maintenance

| Statut | Feature legacy                                                    | Couverture actuelle                                                      | Sources legacy                                     |
| ------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------- |
| ✅     | Migrations versionnees                                            | Disponible en TypeScript.                                                | `db/migrations/*.sql`, `lib/db/migrations.ts`      |
| ✅     | Tests metier                                                      | Disponible via Vitest.                                                   | `tests/test_*.py`, `lib/domain/*.test.ts`          |
| 🟡     | Couverture test tres large imports/analytics/projections/UI smoke | Partiel: bonne base V2, mais moins large que le legacy.                  | `tests/test_*.py`                                  |
| 🟡     | Hooks qualite                                                     | Disponible avec Husky/Commitlint/Prettier/ESLint/Knip; stack differente. | `.pre-commit-config.yaml`                          |
| ❌     | Build PyInstaller                                                 | Non applicable a la V2 actuelle.                                         | `scripts/patrimoine.spec`                          |
| ❌     | Compat SQLite/libsql dans la meme couche DB                       | Non implemente volontairement.                                           | `services/db.py`                                   |
| ✅     | Documentation architecture/source de verite                       | Disponible et mise a jour dans `docs/`.                                  | `docs/ARCHITECTURE.md`, `docs/SOURCE_DE_VERITE.md` |

## Synthese par priorite de portage

### Deja bien couvert

- Socle local SQLite.
- Dashboard patrimoine principal.
- Comptes et transactions CRUD.
- Import Bankin, historique et rollback.
- Mapping categories Bankin.
- Cashflow principal.
- Portefeuille de base: positions, prix, FX, PnL.
- Projections deterministes, Monte Carlo, stress et presets.
- Scopes famille/personne.
- Qualite de donnees generale.

### Portage prioritaire recommande

1. Stabilisation de l'import Bankin scope personne.
2. Confirmation UI du rollback d'import.
3. Validation environnement Trade Republic et sync marche.
4. Workflows immobilier, entreprises et private equity.
5. Analytics portefeuille avancees: Sharpe, VaR/ES, correlation, benchmark, frontiere efficiente.
6. Export PDF ou rapport local.
7. Backups/restauration locale depuis l'UI.

### Features legacy a ne pas porter telles quelles

- Tables separees `revenus` / `depenses`: la V2 doit garder la table unique `transactions`.
- Snapshots weekly obligatoires: utiles pour historique long, mais a reintroduire seulement si le calcul dynamique ne suffit plus.
- Facade entre deux moteurs projection: la V2 a deja consolide le moteur en TypeScript.
- Turso/libsql: contraire a la strategie locale-first actuelle sauf demande explicite.
