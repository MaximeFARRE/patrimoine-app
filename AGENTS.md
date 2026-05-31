<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# Patrimoine App - Agent Operating Manual

Local-first Next.js application for family wealth tracking.

## Commands

| Task               | Command                |
| ------------------ | ---------------------- |
| Run dev server     | `npm run dev`          |
| Build              | `npm run build`        |
| Lint               | `npm run lint`         |
| Check formatting   | `npm run format:check` |
| Fix formatting     | `npm run format`       |
| Dead code analysis | `npm run knip`         |
| Test               | `npm run test`         |
| Seed demo DB       | `npm run db:seed`      |

## Architecture Rules

```text
app/ and components/ -> features/ -> lib/domain/ -> lib/db/
```

- UI components handle display and interactions only.
- Database access lives in `lib/db/`.
- Business calculations live in `lib/domain/` or `features/*/server`.
- Do not access SQLite directly from React components.
- Do not add FastAPI, Tauri, Electron, or a second runtime without documenting the decision in `docs/decisions.md`.
- Keep the app local-first. Do not introduce hosted services unless explicitly requested.
- Keep Python legacy calls behind `lib/legacy/` adapters with JSON inputs and outputs.
- Do not commit `.env`, SQLite databases, exports, imports, or personal financial data.

## Product Rules

- The first screen is the usable app, not a landing page.
- Keep advanced features available but avoid putting every metric at the same visual level.
- Prefer dense, calm, readable operational UI.
- Add functionality progressively: dashboard, imports, accounts, projections, portfolio.

## Git

- Never commit directly to `main`.
- Use feature branches such as `feat/app-foundation`.
- Use Conventional Commit messages. (Validated by Commitlint hook. Incorrect formats will block the commit).
- Commit granularly after each coherent unit.
- Local Husky hooks (`pre-commit` and `commit-msg`) are active to enforce styling, linting, and commit conventions. Do not bypass hooks with `--no-verify`.

## Verification

Before marking work complete:

- `npm run format:check`
- `npm run lint`
- `npm run knip`
- `npm run test`
- `npm run build`

If a command cannot run, report why.
