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
