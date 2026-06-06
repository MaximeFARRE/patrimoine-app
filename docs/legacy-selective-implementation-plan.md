# Plan selectif d'implementation legacy

Derniere mise a jour: 2026-06-06

Ce document transforme `docs/legacy-feature-inventory.md` en plan d'implementation actionnable pour une IA de code. Il ne demande pas de recopier l'ancienne app PyQt/Python: il trie les features legacy selon leur valeur produit, leur coherence avec la V2 Next.js locale-first, et leur cout de maintenance.

## Regles pour l'IA de code

Avant chaque phase:

1. relire `AGENTS.md`;
2. verifier `git status --short --branch`;
3. travailler hors `main`;
4. relire les fichiers existants du domaine avant d'ecrire;
5. garder le sens de dependance `app/ and components/ -> features/ -> lib/domain/ -> lib/db/`;
6. ne pas ajouter de service heberge, FastAPI, Tauri obligatoire, Turso/libsql, ni nouvelle runtime persistante;
7. ne pas committer de DB locale, imports, exports, secrets ou donnees personnelles;
8. committer par unite coherente avec message Conventional Commit.

Checks a lancer avant de terminer une phase:

```bash
npm run format:check
npm run lint
npm run knip
npm run test
npm run build
```

Ajouter aussi `npx tsc --noEmit` quand la phase touche TypeScript, types, queries ou actions.

## Statuts de portage

- `a porter`: utile et coherent avec la V2.
- `a simplifier`: garder l'intention, pas le design legacy exact.
- `a differer`: interessant, mais pas prioritaire pour stabiliser l'app.
- `a ne pas porter`: inutile, contradictoire avec la V2, ou trop couteux pour le gain.

## Tri des features legacy

| Feature legacy                   | Decision                     | Raison                                                                                 |
| -------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------- |
| Recherche globale multi-objets   | `a porter`                   | Fort gain d'usage, faible risque metier, compatible avec la navigation V2.             |
| CRUD personnes                   | `a porter`                   | Les scopes existent deja; il manque la gestion utilisateur de ces scopes.              |
| Backups/restauration locale      | `a porter`                   | Feature de confiance essentielle pour donnees patrimoniales locales.                   |
| Objectifs financiers             | `a porter`                   | Apporte une couche produit claire au-dessus des projections.                           |
| Jalons natifs de patrimoine      | `a simplifier`               | Garder les niveaux/progression, eviter une gamification trop lourde.                   |
| Scenarios sauvegardes            | `a porter`                   | Complete les presets de projection existants.                                          |
| Immobilier dedie                 | `a porter`                   | Domaine patrimonial majeur, absent de la V2.                                           |
| Entreprises dediees              | `a porter`                   | Utile pour patrimoine familial, mais a garder simple.                                  |
| Private equity dedie             | `a porter`                   | Besoin distinct des actifs cotes, mais MVP tres simple.                                |
| Import Trade Republic            | `a differer`                 | Valeur forte mais integration fragile, depend de `pytr` et auth 2FA.                   |
| Alias import/ticker/ISIN         | `a differer`                 | A traiter avec Trade Republic ou une phase marche dediee.                              |
| Analytics avancees portefeuille  | `a porter progressivement`   | Utile, mais doit rester lisible et testee: rendement, drawdown, Sharpe avant frontier. |
| Frontiere efficiente             | `a differer`                 | Trop avance pour le prochain cycle; risque de complexite UI.                           |
| Backtest portefeuille            | `a differer`                 | Utile apres historique de prix robuste.                                                |
| Export PDF/rapport local         | `a porter`                   | Gain concret, sans changer le modele metier.                                           |
| Snapshots weekly stockes         | `a differer`                 | Ne pas reintroduire tant que le calcul dynamique suffit.                               |
| Rebuild snapshots/watermarks     | `a ne pas porter maintenant` | Couple a l'ancien modele weekly.                                                       |
| Tables separees revenus/depenses | `a ne pas porter`            | La V2 doit conserver `transactions` comme source unique.                               |
| Turso/libsql                     | `a ne pas porter`            | Contredit la strategie local-first actuelle.                                           |
| Build PyInstaller                | `a ne pas porter`            | Non applicable a Next.js; garder `patrimoine.command` pour l'instant.                  |
| Widgets Qt/animations Qt         | `a ne pas porter`            | Remplacer par patterns React existants, pas par port UI.                               |

## Phase 0 - Stabilisation avant nouvelles features

Objectif: finir les petites dettes qui rendront les phases suivantes moins risquees.

Travaux:

- Remplacer les derniers `alert()` / `confirm()` natifs par `components/dialog.tsx` ou un composant de confirmation reutilisable.
- Rendre le choix de periode de `/flux` effectif cote query (`12` / `24` mois).
- Normaliser les messages d'erreur des server actions.
- Ajouter ou completer les tests de queries pour portefeuille et projections.

Fichiers probables:

- `components/dialog.tsx`
- `features/cashflow/cashflow-page.tsx`
- `features/cashflow/queries.ts`
- `features/portfolio/queries.ts`
- `features/projections/actions.ts`
- `features/projections/queries.ts`

Acceptance criteria:

- Plus aucun `alert(` ou `confirm(` dans `features/`.
- Le switch 12/24 mois recharge ou recalcule de vraies donnees.
- Les erreurs d'actions affichent un message UI et ne cassent pas la page.
- Tests ajoutes pour les queries modifiees.

## Phase 1 - Personnes, scopes et recherche globale

Objectif: rendre l'app navigable comme un cockpit familial sans ajouter de complexite metier lourde.

Travaux:

- Ajouter une page ou section de gestion des personnes.
- Permettre creation, renommage et suppression controlee d'une personne.
- Empecher la suppression d'une personne qui possede encore comptes/transactions, sauf si un workflow explicite est ajoute.
- Ajouter une recherche globale dans le shell ou une page dediee: comptes, transactions, actifs, categories, imports.
- Conserver le scope dans les liens de resultats.

Fichiers probables:

- `lib/db/schema.sql`
- `lib/db/migrations.ts`
- `features/scope/queries.ts`
- `features/people/actions.ts`
- `features/people/queries.ts`
- `features/people/people-page.tsx`
- `features/search/queries.ts`
- `components/app-shell.tsx`
- `components/nav.tsx`

Modele de donnees:

- Reutiliser `persons`.
- Ne pas creer de table famille tant que `scope=family` suffit.

Tests:

- `features/people/actions.test.ts`
- `features/people/queries.test.ts`
- `features/search/queries.test.ts`

Acceptance criteria:

- Une personne peut etre creee et apparait dans `ScopeSwitcher`.
- Le renommage se voit sur toutes les pages scopees.
- La recherche retourne au moins comptes, transactions et actifs.
- Les resultats respectent le scope actif.

## Phase 2 - Confiance donnees: sauvegarde, restauration et exports simples

Objectif: rendre l'app locale moins risquee pour des donnees personnelles.

Travaux:

- Ajouter une section `Sauvegardes` dans `/donnees` ou une nouvelle route `Parametres`.
- Afficher le chemin de la base locale.
- Creer une sauvegarde manuelle horodatee de `data/patrimoine.db`.
- Lister les dernieres sauvegardes locales.
- Restaurer une sauvegarde avec confirmation forte.
- Ajouter un export CSV des transactions et comptes.

Fichiers probables:

- `features/backups/actions.ts`
- `features/backups/queries.ts`
- `features/backups/backup-service.ts`
- `features/imports/data-page.tsx`
- `lib/db/client.ts`
- `docs/decisions.md` si la strategie backup est precisee.

Contraintes:

- Ne jamais committer les backups.
- Stocker les backups dans un dossier ignore par Git, par exemple `data/backups/`.
- La restauration doit refuser les chemins hors dossier backup sauf demande explicite et validation stricte.

Tests:

- `features/backups/backup-service.test.ts`
- Tests d'actions avec DB temporaire si possible.

Acceptance criteria:

- L'utilisateur peut creer une sauvegarde depuis l'UI.
- L'utilisateur voit la date, taille et chemin des sauvegardes.
- Une restauration demande confirmation et remplace la DB uniquement apres validation.
- Les exports CSV ne contiennent pas de secrets ni de chemins systeme.

## Phase 3 - Objectifs financiers et scenarios sauvegardes

Objectif: donner un usage concret aux projections: objectifs, scenarios et progression.

Travaux:

- Ajouter une table `financial_goals`.
- Ajouter CRUD objectif: nom, scope, categorie, montant cible, montant actuel optionnel, date cible, priorite, statut, notes.
- Calculer le montant mensuel requis pour atteindre un objectif.
- Ajouter statuts: `active`, `achieved`, `paused`, `archived`.
- Ajouter une table `projection_scenarios` ou etendre les presets si c'est plus simple.
- Permettre creation, chargement, suppression et scenario par defaut.
- Ajouter une section objectifs dans `/projections`, pas une page marketing.

Fichiers probables:

- `lib/db/schema.sql`
- `lib/db/migrations.ts`
- `lib/domain/goals.ts`
- `features/projections/queries.ts`
- `features/projections/actions.ts`
- `features/projections/components/*`

Regles metier:

- Les montants sont en centimes.
- Les objectifs peuvent etre scopes famille ou personne.
- Un objectif atteint ne doit pas etre supprime automatiquement.
- Les scenarios doivent rester compatibles avec `PRESET_DEFAULTS`.

Tests:

- `lib/domain/goals.test.ts`
- `features/projections/actions.test.ts`
- `features/projections/queries.test.ts`

Acceptance criteria:

- Un objectif peut etre cree, modifie, marque atteint et archive.
- `/projections` affiche les objectifs actifs du scope courant.
- Le montant mensuel requis gere les dates passees, revenus insuffisants et montants deja atteints.
- Un scenario sauvegarde peut etre charge sans perdre les presets existants.

## Phase 4 - Jalons patrimoniaux simplifies

Objectif: garder la valeur des "native milestones" legacy sans surcharger l'app.

Travaux:

- Creer un module domaine pour calculer des niveaux de progression patrimoniale.
- Utiliser des seuils simples et configurables en code au depart.
- Afficher un bloc discret dans dashboard et projections: niveau actuel, prochain seuil, progression.
- Ne pas ajouter de gamification excessive, badges, animations ou historique dedie.

Fichiers probables:

- `lib/domain/milestones.ts`
- `features/dashboard/queries.ts`
- `features/dashboard/dashboard-page.tsx`
- `features/projections/projections-page.tsx`

Tests:

- `lib/domain/milestones.test.ts`

Acceptance criteria:

- Le niveau est calcule depuis le patrimoine net du scope.
- Le prochain seuil est lisible.
- Le niveau maximal est gere proprement.
- L'UI reste secondaire par rapport aux chiffres principaux.

## Phase 5 - Actifs non cotes: immobilier, entreprises, private equity

Objectif: couvrir les grandes classes patrimoniales absentes sans recopier tous les panels legacy.

Approche:

- Faire un domaine "actifs non cotes" plutot que trois gros panels separes au depart.
- Representer chaque position avec type, nom, valeur, devise, quote-part, date de valorisation et notes.
- Garder l'historique de valorisation simple.
- Integrer ces actifs au dashboard, allocation et projections.

Travaux:

- Ajouter tables pour actifs non cotes et valorisations.
- Ajouter CRUD position non cotee.
- Ajouter quote-part par personne.
- Ajouter historique de valorisation.
- Integrer dans `computeDashboardSummary` ou une nouvelle couche query compatible.
- Ajouter une route ou section: `/patrimoine` ou onglet dans `/portefeuille`.

Fichiers probables:

- `lib/db/schema.sql`
- `lib/db/migrations.ts`
- `lib/domain/private-assets.ts`
- `features/private-assets/actions.ts`
- `features/private-assets/queries.ts`
- `features/private-assets/private-assets-page.tsx`
- `features/dashboard/queries.ts`
- `features/projections/queries.ts`

Modele minimal suggere:

- `private_assets`: id, name, asset_type (`real_estate`, `company`, `private_equity`), currency, owner_note, created_at.
- `private_asset_owners`: asset_id, person_id, ownership_pct.
- `private_asset_valuations`: asset_id, valuation_date, value_cents, source, note.

Ne pas porter maintenant:

- Cash PE par plateforme.
- Statuts PE complexes.
- Graphiques historiques avances.
- Tables separees immobilier/entreprises/PE comme dans le legacy.

Tests:

- `lib/domain/private-assets.test.ts`
- `features/private-assets/actions.test.ts`
- `features/private-assets/queries.test.ts`

Acceptance criteria:

- Une position immobiliere, entreprise ou PE peut etre creee avec quote-part.
- La derniere valorisation alimente le patrimoine net et l'allocation.
- Le scope personne ne montre que sa quote-part.
- Les projections peuvent utiliser ces valeurs dans les buckets existants ou nouveaux.

## Phase 6 - Portefeuille: analytics utiles avant analytics avancees

Objectif: enrichir le portefeuille sans le rendre opaque.

Ordre recommande:

1. performance depuis origine;
2. performance 12 mois si historique disponible;
3. volatilite annualisee;
4. max drawdown;
5. Sharpe ratio;
6. comparaison benchmark simple;
7. correlations et VaR/ES seulement apres historique fiable.

Travaux:

- Ajouter un historique exploitable des prix si les metriques le necessitent.
- Ajouter un module `lib/domain/portfolio-analytics.ts`.
- Afficher une section analytics dans `/portefeuille`, sous les positions et diagnostics.
- Gerer explicitement les donnees insuffisantes.

Fichiers probables:

- `lib/domain/portfolio-analytics.ts`
- `lib/domain/portfolio.ts`
- `features/portfolio/queries.ts`
- `features/portfolio/portfolio-page.tsx`
- `features/portfolio/components/*`

Ne pas porter maintenant:

- Frontiere efficiente.
- Optimisation scipy-like.
- Backtest allocation amelioree.

Tests:

- `lib/domain/portfolio-analytics.test.ts`
- `features/portfolio/queries.test.ts`

Acceptance criteria:

- Chaque metrique affiche `non calculable` si l'historique manque.
- Les calculs ne forcent jamais un prix/FX manquant a zero.
- Les analytics ne masquent pas les alertes de qualite.

## Phase 7 - Reporting local

Objectif: produire un rapport utile sans relancer une usine PDF complexe.

Travaux:

- Ajouter un rapport HTML imprimable ou PDF genere localement.
- Inclure dashboard, allocation, cashflow, portefeuille, objectifs et alertes qualite.
- Ajouter export CSV des donnees principales si non fait en phase 2.

Fichiers probables:

- `features/reports/queries.ts`
- `features/reports/report-page.tsx`
- `app/rapport/page.tsx`
- `components/nav.tsx`

Approche recommandee:

- Commencer par une page `/rapport` imprimable via navigateur.
- Ne generer un vrai PDF serveur que si le besoin est confirme.

Tests:

- `features/reports/queries.test.ts`

Acceptance criteria:

- La page rapport s'ouvre avec le seed demo.
- Le rapport respecte le scope actif.
- Les alertes qualite sont visibles dans le rapport.
- Le rendu print ne depend pas d'un service externe.

## Phase 8 - Import Trade Republic et mapping actifs

Objectif: porter une feature a forte valeur mais seulement apres stabilisation des actifs et analytics.

Prerequis:

- Phase 2 terminee pour backups.
- Phase 5 terminee pour meilleure modelisation des actifs.
- Phase 6 au moins partiellement terminee.

Travaux:

- Decider si `pytr` reste derriere `lib/legacy/` ou si on importe seulement des CSV TR manuels.
- Commencer par import CSV TR manuel, pas login 2FA.
- Ajouter table d'alias import vers actif canonique.
- Ajouter preview ticker/ISIN si necessaire.
- Ajouter workflow de validation avant import.

Fichiers probables:

- `lib/legacy/*` si `pytr` est conserve.
- `features/imports/tr-parser.ts`
- `features/imports/tr-import-service.ts`
- `features/imports/data-page.tsx`
- `lib/db/schema.sql`
- `lib/db/migrations.ts`

Ne pas porter au premier passage:

- Login Trade Republic 2FA.
- Gestion cookie WAF.
- Mise a jour `pytr` depuis l'UI.
- Reset credentials.

Tests:

- `features/imports/tr-parser.test.ts`
- `features/imports/tr-import-service.test.ts`

Acceptance criteria:

- Un CSV TR peut etre previsualise.
- Les actifs inconnus sont proposes avec mapping explicite.
- L'import est dedoublonne et rollbackable.
- Aucun credential TR n'est stocke.

## Phase 9 - Historique long et snapshots, seulement si necessaire

Objectif: reintroduire un historique patrimonial stocke uniquement si les performances ou les analytics l'exigent.

Declencheurs pour lancer cette phase:

- dashboard trop lent sur donnees reelles;
- besoin de courbe historique multi-annees fiable;
- besoin de reporting mensuel stable;
- analytics impossibles sans snapshots.

Travaux possibles:

- Preferer snapshots mensuels a weekly pour reduire le bruit.
- Ajouter une table de snapshots derivee et reconstruisible.
- Ajouter une commande ou action de rebuild explicite.
- Ne pas lancer de rebuild automatique au demarrage.

Ne pas porter:

- Rebuild weekly legacy complet.
- Watermarks complexes tant que le besoin n'est pas prouve.

Acceptance criteria:

- Les snapshots sont reconstruisibles depuis les transactions et valorisations.
- La suppression de snapshots ne detruit aucune donnee source.
- L'UI explique clairement la date du dernier snapshot.

## Ordre recommande

1. Phase 0 - Stabilisation avant nouvelles features.
2. Phase 1 - Personnes, scopes et recherche globale.
3. Phase 2 - Sauvegarde, restauration et exports simples.
4. Phase 3 - Objectifs financiers et scenarios sauvegardes.
5. Phase 4 - Jalons patrimoniaux simplifies.
6. Phase 5 - Actifs non cotes.
7. Phase 6 - Analytics portefeuille utiles.
8. Phase 7 - Reporting local.
9. Phase 8 - Import Trade Republic.
10. Phase 9 - Historique long et snapshots si necessaire.

## Definition globale de reussite

Le portage selectif est reussi quand:

- l'app couvre les workflows patrimoniaux importants de l'ancien projet;
- la V2 reste locale-first, simple a lancer et maintenable;
- les donnees personnelles sont sauvegardables/restaurables;
- les features non cotees, objectifs et analytics sont integrees au modele existant;
- les imports risques sont previsualises, dedoublonnes et rollbackables;
- les features legacy exclues sont documentees, pas oubliees.
