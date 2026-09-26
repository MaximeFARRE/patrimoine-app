<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# Patrimoine App

Local-first Next.js family wealth tracker. Keep context, diffs, and answers lean.

## Behavior

- Think first. State material assumptions and tradeoffs. Ask only when ambiguity changes the result.
- Use the simplest solution that meets the request. No speculative features, one-use abstractions, or unrequested configurability.
- Make surgical edits. Preserve local style; do not refactor or clean unrelated code. Remove only dead code your change creates.
- Define an observable result, implement it, run the smallest sufficient check, and stop when it passes.
- Every changed line must trace to the request.

## Efficiency

- Do not start the app, open a browser, render pages, or take screenshots unless explicitly requested or code/tests cannot verify the behavior.
- Prefer `rg`, targeted file slices, and focused tests. Never dump large files or repeat passed checks.
- Research only when current or external facts are required. Do not plan obvious one-step edits.
- Keep updates and final answers concise. Never delegate unless asked.

## Architecture and Product

```text
app/ and components/ -> features/ -> lib/domain/ -> lib/db/
```

- UI only displays/interacts; business logic belongs in `lib/domain/` or feature servers; database access belongs in `lib/db/`. React components never access SQLite directly.
- Stay local-first. No hosted service or second runtime unless requested and documented in `docs/decisions.md`.
- Keep legacy Python behind `lib/legacy/` JSON adapters.
- Never commit secrets, databases, exports, imports, or personal financial data.
- The first screen is the app, not a landing page. Prefer dense, calm UI with restrained metric hierarchy.

## Git

- Never commit to `main`; use feature branches, Conventional Commits, and active hooks.
- Commit coherent units separately. Before committing, inspect the staged diff.
- Unless approved, split staged changes exceeding 5 files or 150 lines. Keep docs, domain, UI, actions, and tests separate when practical.
- Preserve unrelated user changes and untracked files. Never bypass hooks.

## Verification

- Verify proportionally: edited docs only for docs; focused tests plus TypeScript/lint for isolated logic; full suite once for transversal or high-risk code.
- Never launch or visually inspect the app by default.
- Full suite: `npm run format:check`, `npm run lint`, `npm run knip`, `npm run test`, `npm run build`.
- Report only checks actually run and failures/blockers.
