# Decisions

## 2026-05-28 - Start with a local Next.js app

Decision: build the new Patrimoine app as a local Next.js application backed by SQLite.

Reasons:

- Keep one primary app and one development command.
- Avoid a separate FastAPI service until it is clearly needed.
- Keep the UI modern while preserving a local-first data model.
- Leave room for a future Tauri wrapper after the browser experience is validated.

Consequences:

- Server-side data access is handled inside Next.js.
- SQLite access is centralized in `lib/db`.
- Python legacy code is optional and must remain behind explicit adapters.

## 2026-05-28 - New repo, legacy project as reference

Decision: create a clean repo instead of refactoring the PyQt app in place.

Reasons:

- Avoid carrying UI architecture debt into the new product.
- Keep the old app available as a tested reference for calculations and behavior.
- Rebuild the product experience around fewer, clearer screens.

Consequences:

- Features are ported progressively.
- Metric parity with the legacy app is verified where financial behavior matters.
- The old Python project is not copied wholesale into the new repo at initialization.

## 2026-05-31 - Architecture Desktop & Évaluation Tauri

Decision: Provide a double-clickable macOS launcher (`patrimoine.command`) running Chrome in App mode to act as the lightweight local desktop wrapper, while preparing Tauri boilerplate settings for future native compilation.

Reasons:

- Next.js App Router relies on Node.js runtime operations (like SQLite queries through `better-sqlite3` and filesystem writes).
- Exporting Next.js as a static app (`output: 'export'`) to pack it inside Tauri's default Rust webview would require a complete rewrite of all DB queries and server actions in Rust.
- Packing the entire Node.js server and `node_modules` inside Tauri as a background "sidecar" utility adds substantial weight, startup delays, and lifecycle complexity.
- A macOS shell command launching the compiled production server and calling Google Chrome in `--app` mode (without browser bars/tabs) provides a fast, zero-dependency, native desktop experience for the user.

Consequences:

- The local server starts and stops automatically when the desktop window launcher is invoked/terminated.
- Zero changes are needed to the Next.js database and application layers, preserving the codebase structure.
- Basic Tauri boilerplate config (`src-tauri`) is provided in the repository to support a full native packaging phase later if needed.

## 2026-05-31 - Keep Bankin import reversible and local

Decision: model each Bankin import as a local batch with raw rows, normalized fingerprints, inserted transaction links, and rollback support.

Reasons:

- A local finance app must make imports reversible without manual database edits.
- Deduplication must ignore batches that were rolled back.
- Keeping raw normalized rows helps debug parsing and mapping decisions later.
- Category mappings should be editable without changing the parser code.

Consequences:

- `import_batches` and `import_rows` are first-class tables.
- Imported transactions keep `source = 'bankin'` and an `import_batch_id`.
- Rollback deletes the imported transactions and marks the batch as `rolled_back`.
- Category mapping lives in `category_mappings` and is applied during preview/import.

## 2026-05-31 - Use scoped views instead of separate family/person apps

Decision: use a single app shell with a `scope` URL parameter to switch between the family view and person-level views.

Reasons:

- The family view remains the default cockpit.
- Person-level analysis is useful without duplicating routes or components.
- Queries can filter by `person_id` while keeping shared UI and domain calculations.

Consequences:

- `persons` is part of the core schema.
- `components/scope-switcher.tsx` owns the visible selector.
- `lib/domain/scope.ts` parses and serializes scope values.
- Feature queries accept a `DataScope` where relevant.

## 2026-05-31 - Port core financial calculations to TypeScript

Decision: keep dashboard, cashflow, portfolio, credits, projections and data-quality calculations in TypeScript domain modules.

Reasons:

- Calculations can be unit-tested in the same toolchain as the UI.
- Next.js server components and server actions can call domain code directly.
- Removing Python from the core calculation path simplifies local installation and runtime behavior.
- The app can keep Python only where external data libraries still provide leverage.

Consequences:

- `lib/domain/` is the primary home for business calculations.
- Legacy Python is not called for dashboard, cashflow, portfolio or projection calculations.
- Parity differences with the legacy app must be documented in `legacy-parity-checklist.md`.

## 2026-05-31 - Keep market sync behind a legacy adapter

Decision: keep market price and FX synchronization behind `lib/legacy/sync-market-data.ts`, which runs `scripts/sync_market_data.py`.

Reasons:

- Market data scraping/fetching can depend on Python libraries that are not worth porting immediately.
- The app should still expose a simple local action from `/parametres?tab=donnees`.
- The rest of the product should not know how the sync script is implemented.

Consequences:

- Python remains allowed only behind explicit adapters.
- Sync writes to the same SQLite database used by the app.
- The UI can trigger sync without introducing FastAPI, hosted jobs, or another long-running runtime.

## 2026-06-06 - Store manual backups locally beside the SQLite database

Decision: create manual SQLite backups in `data/backups/` and restore only files validated from that directory.

Reasons:

- Patrimonial data is local and personal, so backup/restore must not require hosted services.
- A visible local path makes the storage model auditable by the user.
- Restoration is destructive and must require an explicit confirmation before replacing the active database.
- CSV exports should be generated on demand and not stored automatically.

Consequences:

- `data/backups/` is ignored by Git.
- Restore refuses path traversal and only accepts timestamped backup filenames.
- The app closes the active SQLite connection before replacing `data/patrimoine.db`.
- Account and transaction CSV exports are served by local API routes without including filesystem paths.

## 2026-07-30 - Keep the progression cockpit factual and automatic

Decision: derive the investment-capacity cockpit from existing transactions and balances without
asking users to create a strategy or accepting personal investment decisions from the app.

Reasons:

- The app should reduce data-entry time and make financial progress visible at a glance.
- Income, expenses, savings capacity, liquidity coverage and trends are mathematical observations.
- Allocation targets, reserve thresholds and product choices depend on personal circumstances.
- Neutral facts remain useful to every family member without presenting financial advice.

Consequences:

- Cashflow calculations exclude internal transfers and investment movements according to shared
  domain rules.
- Negative investment capacity remains visible and is never clamped to zero.
- Three-month comparisons require six covered months; incomplete history is stated explicitly.
- Monthly wealth snapshots are idempotent per family/person scope and are never backfilled with
  invented history.
- Projection income and expenses evolve with their assumptions and are displayed in today's
  constant euros.
- The UI does not qualify results as good or bad and does not prescribe personal actions.
