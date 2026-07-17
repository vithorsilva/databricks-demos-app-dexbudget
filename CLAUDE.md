# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

**DEX Budget** — a demo budget-control app (planejado vs. realizado por centro de custo) built live via vibe coding by DEX | Datasource Expert. The application lives entirely in `app-budget/`, a Databricks AppKit app backed by Lakebase (managed Postgres). The root `README.md` is a pt-BR tutorial on how the project was scaffolded.

The entire UI, seed data, and domain vocabulary are in **Brazilian Portuguese** (statuses: `rascunho` → `em_aprovacao` → `aprovado`/`rejeitado`; roles: `gestor`/`admin`; currency formatted as `R$ 1.234,56`). Keep new user-facing text in pt-BR.

## Spec-Driven Development (mandatory)

This project follows SDD: the spec is the source of truth, code is a generated artifact.

- `.sdd/spec/NNN-*.md` — WHAT to build (functional specs, no code details)
- `.sdd/plan/NNN-*.md` — HOW it was built (architecture, decisions with justification)

Rules (from `.sdd/spec/001-controle-orcamentario.md` §7):
1. Any change starts by updating/creating a spec, then the paired plan, then code — never the reverse.
2. Each evolution gets a new sequentially numbered pair with the same `NNN-name` in both `spec/` and `plan/`.
3. Relevant implementation decisions get recorded in the plan with a one-line justification.

The initial spec also defines the DEX visual identity (light "DEX White" / dark "DEX Navy" themes, navy `#051A35`, blue `#0D4A8B`, red `#ED1C24` as accent only — never as large background; redline bar before section titles; no decorative emojis) and the consumption alert thresholds (normal < 75%, atenção 75–90%, crítico > 90%, estourado > 100%). Consult it before UI changes.

## Commands

All commands run from `app-budget/`:

```bash
npm run dev            # dev server with hot reload (runs appkit sync + typegen first)
npm run build          # build server (tsdown) + client (vite)
npm run typecheck      # tsc -b for both server and client tsconfigs
npm run lint           # eslint
npm run lint:ast-grep  # appkit lint (AST-grep rules)
npm run test           # vitest run + playwright smoke test
npm run test:e2e       # full playwright suite
npx vitest run <file>              # single unit test
npx playwright test tests/smoke.spec.ts   # single e2e test
```

Notes:
- `predev`/`prebuild` run `appkit plugin sync` and `appkit generate-types`; `postinstall` runs typegen.
- `npm start` uses `NODE_ENV=production node dist/server.js` (POSIX env syntax — use bash, not PowerShell, if running it locally on Windows).
- Avoid `npm run dev` right after scaffolding against Lakebase — it can create tables owned by the local dev identity instead of the app (see root README step 12).

## Deployment (Databricks)

- Bundle config: `app-budget/databricks.yml`. Target workspace: `https://adb-954340202698138.18.azuredatabricks.net`, Lakebase project `dex-demo-budget` (branch `production`, database `databricks-postgres`) supplied via the `postgres_project`/`postgres_branch`/`postgres_database` bundle variables.
- Deploy with `databricks apps deploy` (or `databricks bundle deploy`) from `app-budget/`.
- Databricks CLI profiles exist in `~/.databrickscfg` (`DEFAULT`, `dex-producao`, `dex-personalfree`); never auto-select — pass `--profile` explicitly and confirm with the user.
- `app.yaml` injects `LAKEBASE_ENDPOINT` from the app's `postgres` resource at runtime.

## Architecture

AppKit app with an Express server and a React SPA, sharing types end to end:

- **Server entry** `server/server.ts`: `createApp({ plugins: [lakebase(), server()] })`; all app logic hangs off `onPluginsReady`.
- **`server/routes/budget-routes.ts`**: every REST endpoint (cost centers, budgets, budget lines, expenses, fiscal years, dashboard aggregation). Request bodies validated with Zod; SQL runs through `appkit.lakebase.query(text, params)`.
- **`server/routes/schema.ts`**: DDL for the `app` schema (fiscal_years, cost_centers, budgets, budget_lines with `NUMERIC[]` monthly distribution, expenses) plus demo seed. There are **no migrations** — `initSchema` runs `CREATE ... IF NOT EXISTS` at startup and `seedIfEmpty` populates demo data. Schema changes must stay idempotent.
- **`server/routes/types.ts`**: server-side row/DTO types.
- **Client** (`client/src/`): React 19 + react-router 7 + `@databricks/appkit-ui` components + Tailwind 4 + Recharts.
  - `lib/api.ts` — typed fetch client mirroring the server DTOs (the client/server contract; keep both sides in sync when changing routes).
  - `context/AppContext.tsx` — global state: simulated role switch (`gestor`/`admin` persisted in localStorage, no real per-role auth — platform SSO provides the user), active fiscal year, cost centers.
  - `pages/` — one file per route (Dashboard, Budgets, BudgetDetail, Expenses, CostCenter, Admin); routing declared in `App.tsx`.
  - `components/dex.tsx` — shared DEX-branded UI primitives (redline titles, status badges, etc.).

## AppKit references

`app-budget/CLAUDE.md` points to the vendored AppKit docs — read them for plugin/UI APIs:
- Backend: `app-budget/node_modules/@databricks/appkit/CLAUDE.md`
- UI: `app-budget/node_modules/@databricks/appkit-ui/CLAUDE.md`
