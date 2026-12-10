# Zyrels Investment

Local-first multi-asset research workspace / 多资产研究平台。

Phase 01 provides the application foundation and TradingView-style light UI shell. Phase 02 now adds explicit US Stocks daily history sync and readback through the API. Supercharts displays stored candles and volume. Indicators remain pending. Unimplemented controls are disabled and marked planned. No credentials are required to start.

## Requirements

- Node.js 22.13+ on the Node 22 line, or Node 24+ (Node 24 LTS recommended), and npm 10+.
- Python 3.12+ and uv.
- Windows is required for the future MT5 collector, not for this foundation.

If you use the ignored Windows installation at `.tools/bin/uv.exe`, substitute `..\.tools\bin\uv.exe` for `uv` from `backend/`.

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

Never put secrets in `VITE_*` variables. Filled `.env` files, virtual environments, local tools and build output are ignored by Git. The US Stocks daily yfinance fetch is available through the Phase 02 API. A `Configured · Not checked` badge means configuration is present, **not** a verified connection or entitlement.

### Supabase database URI

In Supabase, open **Connect → Direct (Connection string) → URI → Session pooler**. Copy the exact host and project-specific username shown by your dashboard. Session mode (port 5432) supports IPv4. `DATABASE_URL` is separate from the HTTPS Project URL and Storage secret key.

```dotenv
DATABASE_URL="postgresql://postgres.PROJECT_REF:URL_ENCODED_DB_PASSWORD@POOLER_HOST:5432/postgres?sslmode=require"
```

Replace the password placeholder with the database password, not an API key or account password. URL-encode special characters in that password. See [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres).

### Explicit connection checks

After editing `.env`, restart FastAPI. It automatically checks configured services once before accepting requests (up to about 10 seconds with unreachable services). **Data / Settings → Check connections** can run the checks again. These are read-only: PostgreSQL `SELECT 1`, Storage private-bucket metadata, Twelve Data API usage, SEC EDGAR sample submissions metadata FRED GDP series metadata and an AAPL daily history sample via yfinance. Only enabled/configured providers are contacted. Set `YFINANCE_ENABLED=true` to enable the Yahoo Finance check without credentials. For the MT5 terminal MCP check, set `MT5_ENABLED=true` and `MT5_MCP_API_KEY` in `backend/.env`. Enable the terminal internal MCP server at `http://127.0.0.1:22346/mcp`. This authenticated handshake verifies terminal MCP access only. Broker login and market data require separate verification. Restart the backend after editing configuration. An HTTP 401 is reported as Unavailable. A successful check validates only the tested API/resource, not all endpoints, market coverage or licensing. No recurring external polling is added.

Results are held in backend memory for 5 minutes; requests within 60 seconds reuse the last result to limit quota consumption. Normal status reads never make external requests. `Connected` includes a check timestamp; failed checks show `Unavailable`, and expired results show `Check expired`. No raw provider errors or credentials are returned. No tables or market data are created by a connection check. API keys are sent only to their intended provider for authentication.

## Implemented foundation

- React + TypeScript + Vite, Tailwind CSS, shadcn-style Button / Radix Slot, Lucide icons.
- Supercharts shell with TradingView-owned chart controls and collapsible/resizable application watchlist / analysis panels.
- Watchlist uses a modal at widths up to 850px and a resizable sidebar on desktop. Inter fonts are served locally.
- Device-specific panel dimensions in browser LocalStorage via React Resizable Panels.
- Data and Settings pages with loading, offline/retry, empty and configuration states; TanStack Query shares status requests.
- FastAPI health / system / provider status endpoints, Pydantic Settings, restricted CORS and uniform API errors.
- Lazy SQLAlchemy/Psycopg database connection layer and backend-only Supabase Storage service. Configured services receive one read-only startup check; no migrations run automatically.
- Provider base interface and validated, source-attributed candle contract with explicit price basis. The yfinance daily data path is described below.
- ESLint, Prettier, Ruff, Pyright, TypeScript, Pytest and Vitest.

Supercharts now embeds the official **TradingView Advanced Chart Widget** in Light theme. Its own market data, indicators, drawings, symbol search, timeframes, dialogs and chart settings render without Supabase or backend candles. Zyrels navigation and independent research data tools remain available. No new configuration or startup command is required. Internet access to TradingView is required; saved application watchlists still require PostgreSQL.

### Workspace region names

Use **1 Top Toolbar**, **2 Drawing Toolbar**, **3 Chart Canvas**, **4 Main Sidebar**, **5 Icon Sidebar** for future instructions. The requested custom right section will have exactly two columns, 4 + 5, with no added third rail. Its two-column replacement is now implemented for user review. Latest icon cleanup removes functionless app commands and the duplicate Add rail icon; working Watchlist/Info/Fullscreen/Help remain. Add is available in the research watchlist header and Z menu. Details and current review status are in [UI Layout Review](docs/UI_Layout_Review.md).

### Current UI acceptance review

The user's partial approval and remaining revisions are recorded in [UI Layout Review](docs/UI_Layout_Review.md). Approved components stay unchanged; UI-R01–UI-R07 remain open. Full UI lock awaits final user approval, after which development proceeds on function/logic unless the user requests layout changes. No-comment items remain unreviewed.

Search clarification is confirmed: use native All / All sources search with default results, not the stored-research catalog. The previous toolbar/panel action inventory is confirmed in the review record. Z trigger now has the requested circular shape and is aligned to the header in a separate 44px app action column, following the user's direction to keep disallowed insertions outside the native widget. Do not cover native controls as a workaround.

Latest revision verification: 22 frontend tests, formatting/lint/type checks/build passed. Browser confirmed external direct Add/research-list/Analysis entries, a centered research dialog, circular header Z, no page overflow and no overlap between the widget and 44px app column. Native search has All / All sources and default multi-market results after Clear; it still initially pre-fills the current symbol. Automatic empty initial search and native watchlist header add/ellipsis parity remain unresolved widget capabilities. Full UI approval is still pending.

### Regions 4 and 5 — current custom sidebar

Authorized scope: **1 Top Toolbar, 2 Drawing Toolbar and 3 Chart Canvas are unchanged; replace only 4 Main Sidebar and 5 Icon Sidebar.** The hosted widget's `watchlist` is empty and `details` is false to remove its built-in right panels. All other native chart options, renderer and native dialogs remain as before. The chart container responds to the custom side panel's available width; no iframe clipping or internal restyling is used.

The right section now has exactly two columns: the custom main panel and its single integrated icon rail. The formerly independent AppMenu rail is removed. Main panel header starts at the top of the workspace, aligned with the native toolbar row; no empty spacer sits above it. Its compact 44px header keeps title/Add/options aligned on one line, with the options popup anchored below. The circular Z sits above its icon column; navigation remains available. The functional rail buttons are Fullscreen, Research watchlist, Research symbol information, Research Data Window and Help. Clicking the active list/info button collapses the main panel. Z-menu list/info entries open the corresponding panel directly.

Watchlist occupies the entire main panel when selected, with a same-row `+` and `…` header. Add opens the existing stored-series chooser; already-saved/loading/error/empty states remain truthful. The ellipsis opens filter/sort controls without permanent input rows. Rows preserve exact provider/timeframe/price-basis selection, delete action and selected-row indication. List values are **stored research prices**, with source/time details in tooltips, not TradingView live quotes. Backend/schema/provider architecture is unchanged.

Region 5 switches the **entire** region 4 between Watchlist and Symbol information. Watchlist shows only its approved header, stored rows and source caption. The Info icon shows the existing official information widgets in one continuous scroll area, without tabs (Symbol Info, Technical Analysis, and Company Profile/Fundamental Data for supported stocks). No details widgets remain below the watchlist, and inactive panels are unmounted. Native chart symbol changes cannot notify the app; information explicitly labels App selection. A mapped watchlist selection still updates the app/chart configuration and may reset unsaved widget state as before.

The whole-panel correction passed 23 frontend tests, formatting, lint, type checks and production build. Tests verify mutual exclusion of list/information content, supported information widgets and preservation of the main chart node while switching. Watchlist header is user-approved and unchanged; user review of the corrected panel switching remains pending.

Main-panel width supports pointer dragging and keyboard arrows/Home/End, bounded to 260–480px and saved in LocalStorage. Resizing/collapsing/switching panels does not recreate the chart. Narrow screens initially collapse the main panel and open it as a bounded overlay from the same icon rail. The selected full-height panel scrolls internally. Application Add/Help dialogs retain viewport centering.

Verification: 23 frontend tests, formatting/lint/type checks/build passed. Final browser confirmed exactly two custom sidebar columns and one icon rail, same-row Add/options, working filter/Add/info/collapse and keyboard width changes, official lower-panel widgets, 0px Add dialog center offsets and responsive 622px overlay without page overflow. Main-chart node preservation is covered by component tests. No database writes were performed during this UI browser acceptance.

Startup commands/configuration are unchanged. Main chart rendering remains independent of backend candles/Supabase; its required attribution remains visible. Native market availability and drawing/layout persistence limitations still apply. Regions 4/5 await user review; full layout lock is not claimed.

### Widget First ownership

The reuse policy is recorded in [AGENTS.md](AGENTS.md). Prefer an appropriate official TradingView widget for standard market-information display after checking its current capabilities and restrictions. Existing working components remain when replacement has no meaningful benefit. New widgets are introduced only within the requested feature scope.

| Responsibility                                                                                                                                                          | Owner                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Standard charts, drawing tools, indicator UI, symbol search and chart settings                                                                                          | TradingView widget, within embed capabilities                                                                 |
| Symbol/company/fundamental display, basic technical summaries, calendars/news, market overviews/quotes, heatmaps, forex tables and basic screeners                      | Prefer an appropriate official widget when that feature is requested; these are candidates, not all installed |
| Navigation, workspace layout, custom watchlist, Data and Settings                                                                                                       | Zyrels                                                                                                        |
| Independent raw-data collection, shared calculations, technical intelligence, custom research screener, Strategy Lab/backtesting, prediction/forecasting and evaluation | Zyrels                                                                                                        |

Hosted display widgets do not supply raw datasets to the research engine. Central widget options, script URL, symbol/interval mappings and market entry points live in `frontend/src/components/chart/tradingView.ts`; `TradingViewEmbed.tsx` handles the shared embed lifecycle and delivery state.

### TradingView chart integration and limitations

- [Official widget](https://www.tradingview.com/widget-docs/widgets/charts/advanced-chart/), [dynamic symbols](https://www.tradingview.com/widget-docs/tutorials/iframe/build-page/dynamic-symbols/) and [responsive sizing](https://www.tradingview.com/widget-docs/tutorials/iframe/set-widget-size/). The official external embed script uses `autosize`, a height-constrained flex container, Light theme and visible native drawing/top toolbars. Its branding and attribution remain visible.
- Application watchlist clicks map the instrument to an explicit TradingView exchange/symbol and map the saved timeframe to the widget interval. The widget is recreated with those documented options. This is **one-way synchronization**. Changes made inside the cross-origin widget are not reported back to the host. Application selection labels do not claim to track those internal changes.
- US MICs map to NASDAQ/NYSE/AMEX. The existing Yahoo `1155.KL` maps explicitly to `MYX:MAYBANK`; unknown Bursa aliases are not guessed. Use TradingView's built-in search for other instruments. Market shortcuts offer US Stocks, Malaysia Stocks, Forex and Gold with explicit source prefixes, subject to embed/data availability, geography, licensing and delay. TradingView data is separate from yfinance/MT5; provider provenance and price adjustment settings are not interchangeable.
- TradingView controls drawing editing, object management, its dialogs and chart settings. Click inside the chart for any supported Undo/Redo, copy/paste, Delete and other native shortcuts. The host adds no global keyboard interception, clipboard bridge or unsupported iframe API. Shortcut/layout/object-tree availability follows the embedded widget and browser; parity with the full TradingView website or licensed Advanced Charts library is not promised.
- External symbol changes, retries and page reloads recreate the free widget. Unsaved drawings, selected indicators and other widget state may reset. There is no application PostgreSQL save/restore bridge for widget layouts or drawings. Previously saved research layouts/drawings remain in the database; the widget does not render them.
- Custom Python analysis/prediction/forecast overlays, custom Pine scripts and strategies cannot be injected into this widget. The [official FAQ](https://www.tradingview.com/widget-docs/faq/general/) documents widget customization limits. Research OHLCV ingestion, import, providers, APIs, schema and Python calculation engine are preserved for future analysis/backtesting. Data operations are available in Settings.
- Loading/error/retry UI detects embed/frame delivery, not the success of an individual symbol's market data. TradingView itself displays symbol/data availability errors. No backend quote is substituted.

The Phase 03 notes later in this document record the previous manual-chart implementation and its historical verification. The widget integration above supersedes those chart-rendering and chart-control notes; the research-data infrastructure remains unchanged.

Widget acceptance on 2026-12-05 confirmed actual candles/quotes for AAPL, OANDA EUR/USD and OANDA Gold, native indicator dialog, a trendline's native edit/Clone menu, Mac Cmd+Z undo and container resizing (chart height 692px → 567px → restored). Existing `1155.KL` watchlist selection correctly configured `MYX:MAYBANK` with interval 60, but TradingView returned **“This symbol is only available on TradingView”** and no embedded Malaysia candles. This is an observed free-widget market restriction, not missing backend data. No alternate market/provider was substituted.

The native indicator picker opened and accepted EMA, but its remote `pine-facade.tradingview.com` request failed during this browser session. Full indicator calculation and arbitrary clipboard shortcuts were therefore not verified. The drawing menu offered Clone (Cmd+Drag); the host intentionally leaves keyboard handling inside the widget. React Strict Mode initialization was corrected to avoid attaching scripts from discarded effects. Final checks passed 14 frontend tests, formatting, lint, type checks and production build. Tests explicitly cover chart rendering setup with backend reads failing, watchlist mapping and embed cleanup/retry. Backend checks were not repeated because this change modifies no backend files.

### Deferred drawing/layout persistence

**Pending, user-deferred on 2026-12-05; excluded from current work.** Reliable drawing/layout save and restore will be evaluated later using an officially supported chart integration, preferably backed by existing Supabase PostgreSQL. The current free widget still may lose drawings/settings on symbol changes or reloads. This is not marked complete and does not block other authorized work. Resume this item only when the user asks; no duplicate drawing implementation or chart migration is authorized by this pending entry.

### On-demand symbol information

Open **Symbol information** (ⓘ) on the workspace rail. The modal displays the explicit application/watchlist symbol and loads one official TradingView widget at a time:

| Tab                | Official widget    | Scope                                                                                       |
| ------------------ | ------------------ | ------------------------------------------------------------------------------------------- |
| Symbol Info        | Symbol Info        | Application-selected instruments, subject to coverage                                       |
| Technical Analysis | Technical Analysis | TradingView ratings with native interval tabs; initial interval maps from the app selection |
| Company Profile    | Company Profile    | App-mapped stocks only                                                                      |
| Fundamental Data   | Fundamental Data   | App-mapped stocks only; adaptive financial summary display                                  |

No custom quote, technical-rating or financial-data UI/calculation is introduced. Widgets use Light theme, preserved attribution and their own data connections. Opening, closing or switching information tabs does not recreate the main chart. Only the active detail widget loads; closing the modal removes it. Tab navigation supports arrows/Home/End and the modal supports Escape through the existing shared component.

These widgets follow the **application selection**, not unobservable symbol/timeframe changes made inside the Advanced Chart iframe. This is stated in the panel. Forex/Gold omit company/financial tabs; other missing/restricted data remains the official widget's unavailable state. A loaded iframe confirms delivery only, not data availability. Retry reloads that widget alone. Backend/provider/database/calculation code is unchanged; displayed fundamentals are not financial ingestion or model-ready datasets.

The central `tradingView.ts` module now defines all five embed configurations. `TradingViewEmbed.tsx` shares loading, retry, attribution and cleanup; `TradingViewChart.tsx` keeps the chart entry point. Symbol Info retains its official auto-height behavior; the other detail widgets use a height-constrained responsive stage. Configuration was checked against [Symbol Info](https://www.tradingview.com/widget-docs/widgets/symbol-details/symbol-info/), [Technical Analysis](https://www.tradingview.com/widget-docs/widgets/symbol-details/technical-analysis/), [Company Profile](https://www.tradingview.com/widget-docs/widgets/symbol-details/company-profile/), [Fundamental Data](https://www.tradingview.com/widget-docs/widgets/symbol-details/fundamental-data/) and the [official integration tutorial](https://www.tradingview.com/widget-docs/tutorials/iframe/build-page/widget-integration/).

Symbol-information verification on 2026-12-05 passed 17 frontend tests, formatting, lint, type checks and production build. One final browser session confirmed AAPL Symbol Info quotes, a populated standalone Technical Analysis rating, company profile and financial summary, plus EUR/USD Symbol Info and stock-only tab gating. Escape closed the modal. The main chart iframe ID remained unchanged throughout information-tab changes and closing removed the detail iframe. During this check the backend status was unavailable, while hosted charts and information widgets still rendered; no backend fix or data mutation was part of this slice. The standalone technical-summary result does not prove that every Advanced Chart indicator works, and previous market/widget limitations and MT5 deferral remain open.

## Phase 02 US Stocks daily API

Local US Stocks daily history is available through yfinance and PostgreSQL.

- `POST /api/v1/market/sync/yfinance/daily` accepts `{"symbol":"AAPL","start":"2020-08-27","end":"2020-09-02"}`. End is exclusive. Enable `YFINANCE_ENABLED` in `backend/.env`.
- `GET /api/v1/market/instruments/{instrument_id}/candles` accepts timezone-aware `start`, `end` and optional `limit` (up to 10000). The sync response supplies the instrument ID. Reads select yfinance, 1D and split-adjusted explicitly.
- Supports USD equities on Nasdaq, NYSE and NYSE American. Yahoo OHLC is used with `auto_adjust=false`, keeping dividend-adjusted Adj Close separate. Regular hours only. No repair or fallback is applied.
- Daily labels use Yahoo exchange-local midnight converted to UTC. Current-session rows are omitted. Writes validate the entire response before opening a transaction and upsert the requested range atomically.
- Each Yahoo sync refreshes the union of the requested range and stored daily history in one transaction. A PostgreSQL advisory lock serializes concurrent syncs for the same Yahoo symbol. This keeps historical split adjustments consistent while extending history. Background scheduling is disabled. Incremental sync extends the saved series using its database watermark and deliberately revalidates the stored range for split changes.

Settings exposes these operations with success, error and row-count feedback. Leave Start date blank for `POST /api/v1/market/sync/yfinance/incremental`, which accepts `symbol` and exclusive `end`. Initial history must already exist. Each request extends from the saved watermark while refreshing stored history for split consistency. This strategy trades download size for a consistent adjusted series.

`GET /api/v1/market/jobs` returns recent persisted sync/import jobs and their completion or sanitized failure log. A running job has unconfirmed completion and may require review after a process interruption. Candle writes commit atomically, and retries upsert the same series. If data was committed but audit completion fails, the API explicitly reports this partial outcome.

Yahoo daily requests compare returned sessions with exchange-calendars for the validated exchange. Missing sessions, holidays and unexpected sessions are distinguished. Missing sessions are review warnings because listings and suspensions can explain gaps. Previously stored candles omitted by a refresh abort the write. Quality records can be paged through `GET /api/v1/market/instruments/{id}/quality?provider=yfinance&after=0&limit=100`.

`GET /api/v1/market/providers/yfinance/search?query=AAPL` searches supported US equity metadata. The Yahoo adapter implements the shared asynchronous provider contract for US/Malaysia stock search and split-adjusted history. Higher hourly intervals aggregate native bars using market sessions, with Bursa lunch breaks kept separate.

### CSV / Parquet import

Use `POST /api/v1/market/imports` in Swagger with multipart fields `file`, `file_format` (`csv` or `parquet`) and `mapping` (JSON). Example mapping:

```json
{
  "source": "import:myvendor",
  "symbol": "AAPL",
  "exchange": "XNAS",
  "timeframe": "1D",
  "price_basis": "split_adjusted",
  "source_timezone": "America/New_York",
  "is_closed": true,
  "timestamp_column": "timestamp",
  "open_column": "open",
  "high_column": "high",
  "low_column": "low",
  "close_column": "close",
  "volume_column": "volume"
}
```

Choose the actual source, price basis, timeframe and closing status of your file. Each file maps to one symbol and timeframe. Use `volume_column: null` when unavailable. Timestamps must be date/ISO strings or native Parquet timestamps. Naive values use the required source timezone. Ambiguous or nonexistent DST times fail validation. Aware timestamps retain their instant. Data is stored in UTC.

Imports support US equities on XNAS, XNYS and XASE with USD currency. The `import:` source namespace keeps uploads separate from live providers. Read imported records using the candle endpoint's explicit `provider`, `timeframe` and `price_basis` query parameters. Defaults continue to read Yahoo daily split-adjusted records.

The response reports `received`, `written`, `failed`, `duplicates` and up to 100 issue descriptions. Identical duplicates are collapsed. Conflicting duplicates count as both failed and duplicate, preserving the first valid row. Invalid rows are excluded and recorded in `zyinv_data_quality_logs` in the same transaction as valid rows. Reimporting upserts the same source series. A later valid import may update values within that source series.

Limits are 10 MiB per file and 100000 rows, with a 100 MiB decoded Parquet metadata limit. No upload is retained in Storage. Use the upload form in Settings for manual imports and operation history.

## Phase 02 database setup

From `backend/`, with a working PostgreSQL connection configured in `backend/.env`:

```sh
uv run alembic upgrade head --sql
uv run alembic upgrade head
uv run alembic current
```

The first command previews the SQL. The second explicitly applies the migration to the configured database. The current configured database was migrated during local verification. Startup and connection checks remain read-only. Use the backend database role that owns the migration tables. The migration enables row-level security on the tables without adding client-facing policies.

- [x] Versioned PostgreSQL schema for exchanges, instruments, provider symbol mappings and source-attributed OHLCV.
- [x] US Stocks daily yfinance fetch, exchange validation and provider mapping through sync API.
- [x] Historical and watermark-based incremental sync, idempotent upserts and quality logs.
- [x] CSV/Parquet upload, column mapping, source timezone validation, row counts, quality logs and API readback.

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

Phase 02 verified locally on 2026-12-04 with real Yahoo AAPL history and configured Supabase PostgreSQL. Repeated watermark sync retained 6 unique daily candles and persisted successful jobs. Isolated PostgreSQL tests covered CSV and Parquet upload, repeated import, timezone conversion, provider isolation, quality records and failed-job logging, then rolled back the test schema. The Data page form is covered by component tests. Subsequent in-app browser verification passed for rendered AAPL candles/volume, source and price basis, actual last-bar date, full reload, refresh, KL/UTC display switching, narrow-screen watchlist collapse, import mappings and operation history. The verified chart contained 1575 real Yahoo candles with last-bar date 2026-12-03. The browser console showed no errors.

## Next phases

Phase 02 manual daily-data infrastructure is implemented. Incremental requests revalidate stored history for split consistency. Phase 03: real charts, indicators, saved watchlists/drawings, then Malaysia Stocks → Forex → Gold using shared contracts.

The authoritative scope and acceptance criteria are in [Project Proposal v1.1](Zyrels_Investment_Project_Proposal.md). Follow [AGENTS.md](AGENTS.md) for repository instructions. Future dependencies and empty feature directories are intentionally deferred.

The first Phase 03 chart slice reads `GET /api/v1/market/series` and the existing candle endpoint with `latest=true`. Open Supercharts and choose a stored series. Refresh candles reads PostgreSQL and does not contact Yahoo. Use Data to sync more history. The chart opens at the latest candles with 12px bar spacing and right-side breathing room. Scroll left to inspect older data or zoom out for a broader range. The chart keeps Lightweight Charts attribution enabled.

Phase 03 monitor controls use focused modal dialogs. Click the symbol to search Yahoo or select a stored source series, **Indicators** for calculation settings, the layout icon for Save/Restore, and the drawing list icon for saved drawing coordinates. **Chart data** contains provenance, cached provider check, Sync latest and database-only Refresh candles. These controls do not occupy permanent rows above the chart. Dialogs support Escape, focus containment and a close button. The watchlist shows stored closes with compact symbol details.

The shared Python engine provides EMA/SMA, Wilder RSI/ATR and configurable MACD with null warm-up values. Watchlists, layout and time/price drawings use PostgreSQL migrations 0004/0005. Drawing changes use revision checks and session Undo/Redo. UI layout dimensions stay in LocalStorage, temporary selections in Zustand. Phase 03 remains in progress, including final acceptance and MT5-backed Forex/Gold, deferred at the user's request.

Layout verification on 2026-12-05 passed for Symbol Search, Indicators, Saved Layout, Drawing Manager and Chart Data dialogs. Escape restored focus to the trigger. Browser checks at 375px, 622px and 1440px confirmed the toolbar fits without horizontal overflow, and the desktop chart/watchlist remain visible without permanent settings rows. Final checks passed 13 frontend tests, 53 backend tests, formatting, lint, type checks and production build. This verifies the layout revision; complete Phase 03 acceptance remains pending.

### Phase 03 stock monitor

US and Malaysia stock search is explicit (`market=US` or `MY`). Generic history sync uses `POST /api/v1/market/sync/yfinance/history` with market and timeframe; the daily route remains compatible. US 2H/4H use native 1H inputs. Bursa 1H/2H/4H use native 30m inputs and restart at 09:00 and 14:30 local session opens. Closed early-session tails are preserved. The UI limits Bursa hourly requests to 30 days because their native source interval has shorter coverage. Previously stored history falling outside provider retention causes an explicit failure rather than mixing adjustment vintages or sources.

Watchlist change and change % compare the latest two **closed stored candles in that exact series**, including timeframe and price basis. They are not live quotes or necessarily daily changes. Filter by symbol/company and sort by saved order, symbol or change %. Sync latest refreshes the watchlist after commit.

Date-range buttons anchor to the latest stored candle. They page older PostgreSQL candles as needed, preserving the current viewport while history loads. All fits stored candle history. Crosshair updates the OHLC/volume header. Log and auto-scale settings are saved with the workspace layout. Indicators supports the six EMA presets (5/10/20/50/100/200) alongside a custom EMA period, SMA, RSI, ATR and MACD.

`GET /api/v1/market/session?exchange=XNAS` returns a UTC as-of and scheduled state from the local exchange calendar. The UI refreshes this local calculation once per minute, with a two-minute freshness limit; it makes no external quote requests. Calendar holidays, DST, early closes and Bursa lunch are covered. Scheduled state cannot confirm unscheduled halts, emergency closures or broker sessions. Quote delay remains explicitly unknown. Forex/Gold remain deferred with MT5.

Real integration verification on 2026-12-05 persisted AAPL 4H (8 candles), 1155.KL daily (4), 1H (28) and 4H (8), with correct USD/MYR, exchange and native interval provenance. Yahoo search found AAPL and 1155.KL in the explicit markets. AAPL daily pagination returned 1000 + 575 ordered, unique bars. Isolated PostgreSQL tests verified watchlist changes, layout scale settings, optimistic conflicts and drawing save/delete/restore, then rolled back their test schema.

At widths up to 850px, the watchlist opens in a modal so its rows keep usable widths and leave chart space available. Desktop keeps the resizable sidebar. Browser acceptance verified complete history loading, Malaysia 1H/4H switching, watchlist filter/sort, EMA preset overlays, saved logarithmic scale after reload, drawing edit/Undo/Redo/restoration and temporary ruler measurements. Verification used AAPL and 1155.KL; the latter's 1H series was saved to the watchlist. The drawing was restored to its original price and the layout returned to linear scale.

Final Phase 03 stock-slice verification on 2026-12-05 passed 59 backend tests, 17 frontend tests, formatting, lint, type checks and production build. Tablet watchlist modal and automatic sidebar collapse were verified after a clean browser reload. No new browser console errors were observed during acceptance. Full Phase 03 remains incomplete while MT5 Forex/Gold are deferred; quote delay remains unknown and scheduled sessions cannot verify live trading operations.

### Research Data Window

Use the table icon in region 5 to open Data Window in the existing main panel. It shows Zyrels stored OHLCV, bar change (close minus open), volume, Python EMA 20/50/100/200 and Bollinger Bands. Select a closed research candle; the initial selection is the latest closed bar. Date/time display uses Asia/Kuala_Lumpur without changing aggregation or stored UTC timestamps. Missing/warm-up values are shown as —, never zero.

The panel requires an exact app symbol/timeframe match. Multiple provider/price-basis matches require explicit selection; no silent fallback, new history sync or third-party quote call occurs. Backend failure leaves the TV chart working independently. Indicator history over the existing 10000-bar limit reports an error while retaining OHLCV.

BB calculation: close SMA(20), population standard deviation over the same 20 observed closed bars, upper/lower = basis ± 2σ; no future bars or session filling. EMA keeps the existing SMA seed. These research values do not follow the hosted TradingView crosshair or its internal symbol/indicator changes. No Object Tree is included.

Verification: 27 frontend tests, 4 Python indicator tests, frontend/backend lint/types, formatting and frontend production build passed. Final browser verified real stored AAPL OHLCV/EMA/BB, changing to a historical candle and restoring latest, one icon rail and no page overflow. Numeric display was subsequently rounded for readable stock prices (2 decimals, other markets up to 5); raw stored values remain unchanged. No database writes were performed.

### Native TradingView sidebar

Start the frontend with the same `npm ci` and `npm run dev` commands. The chart embed enables TradingView's Watchlist, Symbol Details and Hotlists. Zyrels research panels start collapsed and open from the app icon sidebar. The seeded native watchlist and the database-backed research watchlist are independent.

The hosted chart loads TradingView's Bollinger Bands and Volume on startup. Add MACD on demand from the native Indicators menu. The native Compare menu starts without a preset comparison symbol.

Open **News Feed** or **Economic Calendar** from the workspace icon sidebar after starting the frontend. These standalone TradingView embeds need internet access and load when their panels open.

The native Watchlist opens with the requested stock, commodity, index, forex and BTCUSD symbols, followed by AAPL and Maybank. TradingView controls quote availability for each configured source.

Use the fixed right icon sidebar to open Workspace settings over Supercharts. The old `/data` and `/settings` URLs open the same dialog. Supercharts also shows the research and chart actions in that same sidebar.

Mapped symbols in the saved Zyrels Watchlist are included in the native TradingView Watchlist. The chart reloads when that symbol list changes. TradingView edits stay inside the widget.

Both Watchlists read the shared symbol roster from PostgreSQL. Apply the watchlist roster migration with `uv run alembic upgrade head` from `backend` before starting or restarting FastAPI. The migration saves the existing 17 TradingView identifiers and leaves candle ingestion to the existing sync flow.

In the Settings dialog, use **Save chart defaults** to remember the starting timeframe and Bollinger Bands, Volume and MACD choices in this browser. These choices apply when Zyrels next opens or reloads.

Phase 04 starts with EMA Intelligence in the Research Data Window. Select a stored series and closed candle to view its EMA alignment, EMA5 crosses, spread, distance and slope. It uses the existing local startup commands and needs no migration. See [EMA Intelligence v1.0](docs/research/EMA_INTELLIGENCE.md).

In Research Data Window, **Show EMA chart** opens a local Lightweight Charts view of the selected stored candles, six EMA lines and EMA5 crossing markers. Selecting a candle in that chart updates the same research details below.

Open **Analysis** from the right icon sidebar for the full-width EMA research chart. The series selector uses the stored symbol, timeframe, provider and price basis. The local startup commands are the same as for Supercharts.

The Analysis toolbar selects the stored symbol and timeframe for the chart and its EMA calculations. Data Window starts with **Indicators**. Click any section heading to collapse or expand it independently. Use the EMA checkbox to hide or restore the EMA group, and expand EMA to choose lengths 5, 10, 20, 50, 100 and 200. Separate checkboxes control the other overlays.

Analysis starts with current support and resistance, BOS/CHoCH, confirmed chart patterns and confirmed EMA Flips. The chart shows one marker per bar. Select a candle to read the complete events in Data Window. Indicators has separate toggles for swing labels, historical trendlines, sweeps, false breakouts, candlestick patterns and crossover arrows.

Analysis also shows confirmed structure levels, BOS/CHoCH, sweeps, pattern and divergence events, EMA Flip states and historical outcomes, and independent market-regime labels. Use **Indicators** for structure and pattern overlays. Use the **Higher timeframe** field in Data Window to compare alignment from the same stored provider and price basis. The existing local startup commands and database schema apply.

Formula review updates preserve independent three-bar false-breakout windows (Structure v1.2), distinguish mixed EMA alignment from market direction (Regime v1.1), and count exact terminal-return targets despite floating-point rounding (EMA Flip v1.1). Data Window uses the same server-computed Flip outcome statistics as the API.

Phase 04.1 separates evaluated, pending and unavailable EMA Flip outcomes by confirmation date. The indicators endpoint accepts `ema_slope_lookback` (default 5) and two distinct supported periods via `ema_distance_first` and `ema_distance_second` (defaults 5 and 20). Trend strength uses the absolute EMA20 percentage slope over that lookback. A zero ATR baseline yields unavailable volatility. Analysis uses the existing startup commands above and requires no schema migration.

### Phase 05 — Strategy & Backtesting

Start the app with the existing local startup commands. Open **Backtesting** from the right icon sidebar or visit [Strategy & Backtesting](http://127.0.0.1:5173/backtesting). Use the compact settings column to choose a market, dates, rules and costs, then run. Results show price/equity/drawdown and four summary metrics. Expand performance, holdout and trade sections for details. On smaller screens, settings and results stack vertically. The simulation uses closed OHLCV from that provider and price basis. An empty catalog or insufficient warm-up prevents a run. No migration is required.

- **Strategy Lab** selects EMA crossover, alignment or confirmed Flip for entry and exit. Risk controls support fixed, ATR and confirmed-support stops, plus fixed, reward/risk or dynamic-resistance targets. Choose cash-allocation or risk-budget sizing.
- **Simulation** uses closed-bar signals and next observed open fills, charges commission/spread/slippage, and takes the stop first if both levels touch on one bar. Price markers, equity, drawdown, trade details and performance metrics use the backend fills.
- **Validation** can reserve a chronological holdout and split it into consecutive independently funded folds. Each uses the same preselected settings and earlier-only warm-up. Strategy editing and performance comparisons are manual.
- **Record and export** saves strategy snapshots and run results in this browser's IndexedDB. Compare with any archived run and export JSON with parameters, the strategy algorithm version, the input SHA-256, bars, trades, curves and metrics. The backend requests no write access.
- `POST /api/v1/backtesting/runs` accepts the exact instrument ID, provider, timeframe, price basis, UTC date range, strategy and cost assumptions. See [Backtesting Rules v1.0](docs/research/BACKTESTING_RULES.md) for execution and metric definitions.

The baseline is long-only and cash-funded. It uses a small shared Python simulator to make event ordering and conservative fill assumptions explicit. VectorBT sweeps, automated fitting and account-wide history remain outside this baseline. AAPL daily verification with existing stored yfinance split-adjusted data produced 40 trades with defaults. The browser check also covered two holdout folds, chart rendering, archive, a fee comparison, version saving and JSON download. This run describes the stored sample and settings.

The Backtesting right sidebar **?** button opens the usage guide. Expand **Calculations** for grouped execution, costs, sizing, risk, performance and validation formulas with examples.

The usage guide includes English and Chinese explanations and formulas. Rule definitions use left-aligned text with the translation directly below each explanation.

Guide rule entries stack the title, English explanation and Chinese translation vertically.

The former TradingView chart help dialog and Chart help rail action have been removed. The Backtesting question-mark action opens its dedicated bilingual guide.

All right-sidebar actions stay visible across workspace pages. Backtesting can open the shared research drawers directly.

### Phase 06 — Fundamental and Macro Research

Use the existing startup commands. Apply the new migration from backend with `uv run alembic upgrade head`. Open **Fundamentals and Macro** from the fixed right sidebar or [Research](http://127.0.0.1:5173/research).

Enter a verified SEC CIK to fetch USD US-GAAP statements. Select FRED CPI/PPI/rate/GDP/employment/yield/dollar series to request an explicit historical vintage. Both use the existing backend SEC/FRED configuration. Select a saved PostgreSQL snapshot, choose an as-of date and click **Apply date**. Date-only financial publications become eligible the next UTC day. Reports retain source, report period, publication date, revision and currency. Financial ratios display N/A when their inputs are unavailable. Archived results export as JSON.

Malaysia statements, BNM observations, PMI and research calendar events use the validated official-data JSON import. Fill source URLs, publication dates, revision IDs and full-unit values in the UI template. Corporate events preserve actual, expected and previous values independently. Automatic Malaysia/BNM ingestion and full statement taxonomy coverage remain unimplemented.

Verification used a real SEC AAPL fetch (284 normalized report groups), migration application, saved snapshot reading and a historical FRED GDP vintage (19 observations as known on 2025-01-01). A current-vintage FRED attempt failed before the historical request succeeded. The UI rendered real financial metrics and archived GDP. Automated tests cover date cutoffs, revisions, units, ratios, missing data and imports. Final date control now uses explicit Apply after browser date-entry automation did not reliably commit. Its final browser acceptance remains unverified because browser tools became unavailable.

### Phase 07 — Market Screener

Use the existing startup commands. From `backend`, apply migrations with `uv run alembic upgrade head` so `0008_saved_screens` exists after the Phase 06 snapshot table. Open **Screener** from the right icon sidebar or [Market screener](http://127.0.0.1:5173/screener).

The page screens stored candles only. Each row keeps one provider, timeframe and price basis. RSI, ATR and EMA status come from the shared Python engine; annual market cap, valuation, growth and financial ratios come from `financial_analysis` v1.0. A financial snapshot is used only when its subject equals the instrument symbol and only one provider stored that subject. SEC CIK snapshots are not mapped onto tickers. Missing inputs stay N/A. Bar times are stored in UTC and shown in Asia/Kuala_Lumpur; the display zone does not rebuild bars.

`POST /api/v1/screener/run` accepts the filter body. Saved screens are `GET`/`PUT /api/v1/screener/screens` and `DELETE /api/v1/screener/screens/{name}`. A mapped symbol opens Supercharts. Every row can open its stored series on Analysis. The official TradingView screener widget is not used: it screens TradingView's universe and cannot apply this engine to the synced research pool or save screens in PostgreSQL.

EMA Flip, BOS, CHoCH, prediction probability, macro-to-symbol joins, DCF and peer comparison are listed on the page and are not inferred. Forex and gold stay in **Other synced assets** unless their stored exchange is an explicit US or Malaysia stock MIC. The screener does not filter on prediction frequency: the Phase 08 baseline is not a calibrated probability, and no screener threshold is specified.

### Phase 08 — Prediction

Use the existing startup commands. From `backend`, apply migrations with `uv run alembic upgrade head` so `0009_predictions` creates `zyinv_prediction_runs`, `zyinv_predictions` and `zyinv_prediction_outcomes`. Open **Prediction** from the right icon sidebar or [Prediction](http://127.0.0.1:5173/prediction).

The page reads one stored candle series. It does not mix providers or price bases, and it does not calculate a series longer than 10000 closed bars. Output is a research frequency, not an order. `probability` stays empty until a calibration method is specified. The model version is `historical-frequency-1.0`. Rules are in [Prediction baseline v1.0](docs/research/PREDICTION_BASELINE.md).

`POST /api/v1/predictions/runs` requires the series, target, horizon, minimum training labels and test-window length. Price direction has no written default horizon: up, down and exact-equality neutral compare the close `h` closed bars later. EMA Flip success reuses the shared Flip v1.2 outcome. Enter 10 and 2% to use that specification. Walk-forward freezes class counts at the first bar of each test block. Later bars do not change an earlier block.

`GET /api/v1/predictions/runs` lists saved runs. `POST /api/v1/predictions/runs/{id}/evaluate` compares pending rows with candles stored since the run. It writes the actual class and does not refit the saved frequency. Times are stored in UTC and shown in Asia/Kuala_Lumpur. The display zone does not rebuild bars.

Trend continuation, trend reversal, breakout, support/resistance break, target hit, volatility change and a scikit-learn comparison are not implemented. No label rule or calibration method is specified for them. Horizon, training size and test-window defaults for price direction are left for CHIN PING to set.
