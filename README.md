# Zyrels Investment

Local-first multi-asset research workspace / 多资产研究平台。

Phase 01 implements the application foundation and TradingView-style light UI shell. It does **not** fetch market data, render real candles, run indicators, or execute trades. Unimplemented controls are disabled and marked planned. No credentials are required to start.

## Requirements

- Node.js 22.13+ on the Node 22 line, or Node 24+ (Node 24 LTS recommended), and npm 10+.
- Python 3.12+ and uv.
- Windows is required for the future MT5 collector, not for this foundation.

This checkout also has an ignored local uv installation at `.tools/bin/uv.exe`. On this machine, you can substitute `..\.tools\bin\uv.exe` for `uv` when working inside `backend/`.

## Local startup

From the project root, install the frontend:

```powershell
npm ci
npm run dev
```

In a second terminal:

```powershell
cd backend
uv sync --locked
uv run python -m app --reload
```

Open [Supercharts](http://127.0.0.1:5173). The API listens only on `127.0.0.1:8000`; interactive API documentation is at [Swagger UI](http://127.0.0.1:8000/docs).

Both commands stay in their terminals. Press Ctrl+C in each terminal to stop them. No deployment, public hosting, or background sync is performed.

## Configuration

Use only local `backend/.env` and `frontend/.env` files. Both are Git ignored. Keep service credentials in `backend/.env`; `frontend/.env` contains only public API URLs. **Do not overwrite existing values.** Defaults allow startup without either file. Restart the backend after changes; Python reload does not reliably watch `.env`.

- Database: `DATABASE_URL` (Supabase PostgreSQL connection string).
- Storage: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` (private `zyinv-storage`).
- Providers: default disabled; enabled providers with missing credentials show `Configuration required` without preventing startup.
- `APP_HOST` is restricted to `127.0.0.1`. CORS defaults to the local Vite origins; it is not authentication.
- `APP_TIMEZONE` defaults to `Asia/Kuala_Lumpur`. Backend market timestamps normalize to UTC.

Never put secrets in `VITE_*` variables. Filled `.env` files, virtual environments, local tools and build output are ignored by Git. Market-data adapters are deferred to their integration phases. A `Configured · Not checked` badge means configuration is present, **not** a verified connection or entitlement.

### Supabase database URI

In Supabase, open **Connect → Direct (Connection string) → URI → Session pooler**. Copy the exact host and project-specific username shown by your dashboard. Session mode (port 5432) supports IPv4. `DATABASE_URL` is separate from the HTTPS Project URL and Storage secret key.

```dotenv
DATABASE_URL="postgresql://postgres.PROJECT_REF:URL_ENCODED_DB_PASSWORD@POOLER_HOST:5432/postgres?sslmode=require"
```

Replace the password placeholder with the database password, not an API key or account password. URL-encode special characters in that password. See [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres).

### Explicit connection checks

After editing `.env`, restart FastAPI. It automatically checks configured services once before accepting requests (up to about 10 seconds with unreachable services). **Data / Settings → Check connections** can run the checks again. These are read-only: PostgreSQL `SELECT 1`, Storage private-bucket metadata, Twelve Data API usage, SEC EDGAR sample submissions metadata and FRED GDP series metadata. Only enabled/configured providers are contacted. Yahoo/MT5 adapters are not implemented yet and are not probed. A successful check validates only the tested API/resource, not all endpoints, market coverage or licensing. No recurring external polling is added.

Results are held in backend memory for 5 minutes; requests within 60 seconds reuse the last result to limit quota consumption. Normal status reads never make external requests. `Connected` includes a check timestamp; failed checks show `Unavailable`, and expired results show `Check expired`. No raw provider errors or credentials are returned. No tables or market data are created by a connection check. API keys are sent only to their intended provider for authentication.

## Implemented foundation

- React + TypeScript + Vite, Tailwind CSS, shadcn-style Button / Radix Slot, Lucide icons.
- Supercharts shell, shared timeframe, temporary chart timezone, fullscreen, collapsible and resizable watchlist / analysis panels.
- Watchlist automatically collapses below 620px; the tool rail can reopen it. Inter fonts are served locally.
- Device-specific panel dimensions in browser LocalStorage via React Resizable Panels.
- Data and Settings pages with loading, offline/retry, empty and configuration states; TanStack Query shares status requests.
- FastAPI health / system / provider status endpoints, Pydantic Settings, restricted CORS and uniform API errors.
- Lazy SQLAlchemy/Psycopg database connection layer and backend-only Supabase Storage service. Configured services receive one read-only startup check; no migrations run automatically.
- Provider base interface and validated, source-attributed candle contract with explicit price basis. No concrete market provider is installed yet.
- ESLint, Prettier, Ruff, Pyright, TypeScript, Pytest and Vitest.

The default AAPL selection is instrument metadata only, not a saved watchlist item or fetched quote. Price, session and price basis remain unavailable until real data exists. Chart timezone changes are temporary; persisted business settings and drawings require PostgreSQL in later phases. The chart shell deliberately contains no simulated prices. TradingView Lightweight Charts will be introduced with the actual monitor in Phase 03.

## API

| Method | Endpoint                           | Meaning                                                    |
| ------ | ---------------------------------- | ---------------------------------------------------------- |
| GET    | `/api/v1/health`                   | Application liveness, independent of Supabase/providers    |
| GET    | `/api/v1/system/status`            | Safe configuration summary; no secrets or network checks   |
| GET    | `/api/v1/providers/status`         | Provider enablement / required configuration               |
| POST   | `/api/v1/system/check-connections` | Read-only configured-service checks; cached for 60 seconds |

States: `ready` (local backend only), `disabled`, `configuration_required`, `not_checked`, `connected`, `unavailable`, `stale`. Refresh status reads configuration and cached results; use Check connections for explicit verification. Storage writes fail safely when unconfigured and reject unsafe object paths. Provider credentials are never returned by these endpoints.

## Quality checks

From the project root:

```powershell
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

From `backend/`:

```powershell
uv run ruff format --check .
uv run ruff check .
uv run pyright
uv run pytest
```

Use `npm run format`, `uv run ruff format .` and `uv run ruff check --fix .` to apply formatting / safe lint fixes. Tests use explicit fixtures and do not require credentials or contact market providers.

Phase 01 verified locally on 2026-12-04: 25 backend tests, 3 frontend tests, formatting, lint, type checks, frontend production build, and no-credentials HTTP startup. Browser checks covered desktop/narrow layouts, shared timeframe, panel collapse/expand, keyboard resizing and configuration pages. The in-app browser rejects the Fullscreen API; the UI displays an error and remains usable. Fullscreen in a supporting external browser has not been verified. Subsequent connection-check changes add mocked coverage for authentication errors, private buckets, caching and explicit frontend checks. Real API results are runtime state, not guaranteed by this document. The test client emits one upstream HTTPX deprecation warning; tests pass.

## Next phases

Phase 02: US Stocks first vertical slice, PostgreSQL migrations, yfinance adapter, historical sync, CSV/Parquet import and data quality logs. Phase 03: real charts, indicators, saved watchlists/drawings, then Malaysia Stocks → Forex → Gold using shared contracts.

The authoritative scope and acceptance criteria are in [Project Proposal v1.1](Zyrels_Investment_Project_Proposal.md). Follow [AGENTS.md](AGENTS.md) for repository instructions. Future dependencies and empty feature directories are intentionally deferred.
