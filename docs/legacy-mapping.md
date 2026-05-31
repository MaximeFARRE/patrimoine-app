# Legacy Mapping

This document tracks how the PyQt legacy project maps to the new Next.js app.

Legacy project:

```text
/Users/macbook/Documents/Projet perso/portfolio-tracker
```

## Status Values

- `planned`: not started
- `typescript`: ported to TypeScript
- `legacy-python`: temporarily called through an adapter
- `deferred`: intentionally postponed
- `dropped`: intentionally removed

## Domains

| Legacy area                      | New area                          |     Status | Notes                                                          |
| -------------------------------- | --------------------------------- | ---------: | -------------------------------------------------------------- |
| `services/cashflow.py`           | `lib/domain/cashflow`             |    planned | Port standard monthly metrics first.                           |
| `services/snapshots*.py`         | `features/dashboard`              | typescript | Dashboard MVP is built with metric calculations.               |
| `services/imports.py`            | `features/imports`                | typescript | Bankin CSV preview/import/rollback is fully implemented.       |
| `services/repositories.py`       | `lib/db`                          | typescript | SQLite foundation, schema, and query functions are active.     |
| `services/projections.py`        | `features/projections/trajectory` |   deferred | Product name: Trajectoire.                                     |
| `services/prevision*.py`         | `features/projections/simulation` |   deferred | Product name: Simulation. May stay in Python initially.        |
| `services/bourse_analytics.py`   | `features/portfolio`              |   deferred | Keep advanced analytics after the dashboard/import foundation. |
| `services/efficient_frontier.py` | `features/portfolio`              |   deferred | Candidate for legacy Python adapter.                           |
| PyQt pages and panels            | `app/` and `features/*`           |    dropped | Use as UX reference only when useful.                          |

## Metrics To Verify First

| Metric           | Legacy source                | New source        |     Status |
| ---------------- | ---------------------------- | ----------------- | ---------: |
| Net worth        | snapshots services           | dashboard metrics | typescript |
| Liquid assets    | `liquidites.py` / snapshots  | dashboard metrics | typescript |
| Monthly income   | `cashflow.py`                | cashflow metrics  | typescript |
| Monthly expenses | `cashflow.py`                | cashflow metrics  | typescript |
| 12-month savings | `cashflow.py`                | cashflow metrics  | typescript |
| Allocation       | snapshots and asset mappings | dashboard metrics | typescript |
