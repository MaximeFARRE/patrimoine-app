# Patrimoine App

Local-first Next.js app for family wealth tracking.

This repo is the clean rewrite of the previous PyQt project. The legacy app remains the calculation reference while the new product experience is rebuilt progressively.

## Stack

- Next.js 16
- React 19
- TypeScript
- SQLite via `better-sqlite3`
- Tailwind CSS
- Vitest

## Getting Started

Install dependencies:

```bash
npm install
```

Create the local SQLite database:

```bash
npm run db:migrate
```

Seed demo data:

```bash
npm run db:seed
```

Run the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Checks

```bash
npm run lint
npm run test -- --run
npm run build
```

## Local Data

The app writes local data to:

```text
data/patrimoine.db
```

SQLite databases, imports, exports, and environment files are ignored by Git.

## Current Scope

Implemented foundation:

- local Next.js app
- centralized SQLite access
- demo seed
- dashboard metrics
- first dashboard shell

Next priorities:

- harden the dashboard data model
- add Bankin CSV preview/import
- add account and transaction screens
- map legacy metrics one by one
