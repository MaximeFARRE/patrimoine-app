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
