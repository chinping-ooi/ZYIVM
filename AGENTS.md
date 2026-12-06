# Project instructions

- Reply to the user in an English / 中文 mix.
- Treat `Zyrels_Investment_Project_Proposal.md` v1.1 as the authoritative specification.
- Phase 01 scope is frozen. Implement locally; do not publish or deploy.
- Keep the backend on `127.0.0.1`. Do not add authentication, broker execution, SQLite fallbacks, or extra infrastructure.
- Missing external credentials must not prevent startup. Report actual configuration and connectivity separately; never imply a provider is connected without a successful check.
- Keep secrets in backend environment variables. Never commit populated `.env` files, expose credentials to the frontend, or log connection strings.
- Use only local `backend/.env` and `frontend/.env` configuration files. Do not create environment example/template files. Both `.env` files stay Git ignored; preserve existing values when editing.
- Keep frontend UI, backend services, provider adapters, and calculations separate. Reuse shared modules; create only files that have a purpose.
- Implement indicators in the shared Python engine when needed. Complex research algorithms need a versioned specification before implementation.
- Use npm workspaces for frontend packages and uv for Python. Commit package-lock.json; use npm ci for reproducible installs. Do not install future-phase research dependencies.
- Avoid routine browser previews, screenshots, and repeated checks. Use browser verification only for meaningful UI changes, debugging, or when the user asks.
- Run formatting, lint, type checks, and relevant tests before marking work complete. Report verification limits.
- Update README startup instructions and the phase checklist when implementation changes.

## Third-Party Widget Reuse Policy

**Widget First, Custom Only When Necessary.**

- Check the current official TradingView Widget capabilities before implementing standard financial visualization or market-information UI.
- Prefer supported official widgets for charts, drawing tools, indicators UI, symbol search, timeframe switching, symbol info, company profiles, fundamental-data display, technical summaries, economic calendars, news, market overviews, heatmaps, forex tables and basic screeners where appropriate.
- Do not recreate supported widget features unless a concrete Zyrels requirement cannot be satisfied. Document the missing capability and the reason for custom implementation.
- Preserve working custom components when replacement offers no meaningful benefit, especially the existing custom watchlist, application navigation and workspace layout.
- Centralize TradingView configuration, market entry points, symbol mapping and interval mapping. Reuse the existing integration modules; add abstractions only when another implemented widget needs them.
- Use only officially supported widget APIs, attributes and configuration. Do not scrape widget data or use undocumented internal interfaces. Treat symbol synchronization, keyboard controls, layouts, persistence and overlays according to the actual widget's supported capabilities.
- Check market coverage, licensing, delay, availability, attribution and synchronization limits. Show real loading/error/unavailable states and document verification limits. Never silently substitute a different market or data source.
- Keep hosted widget data and UI separate from Zyrels research datasets and calculation results. A rendered widget is not a backend data API or proof that a research provider is connected.
- Preserve independent backend OHLCV, financial/macro ingestion and the shared Python engine when raw data is needed for analysis, backtesting or model evaluation.
- Build Zyrels-specific components for data management, settings, technical intelligence, custom research screening, strategies, backtesting, prediction, forecasting and evaluation.
- Widget candidates do not authorize implementing future phases or adding every widget at once. Follow the requested task scope and phase acceptance criteria.
- Avoid unnecessary dependencies, duplicate implementations and over-engineering.

## Approved native TradingView layout — explicit authorization, 2026-12-05

- The user explicitly authorized replacing the custom chart header/watchlist with native TradingView controls: “yes, but need follow tv layout”. This supersedes the previous fixed custom-header layout only for this approved switch.
- The approved layout is now one full TradingView chart workspace: native toolbar, drawing toolbar, chart and built-in watchlist/details panels. Do not add a duplicate custom chart header, Indicators dialog, timeframe/chart-type menus or panel rail.
- Follow TradingView's native layout, typography, popups and available interactions. Do not mask/crop/reposition iframe internals or recreate unsupported full-website features.
- Keep Zyrels navigation and research tools accessible through the compact Z menu outside native chart controls. Preserve the independent database watchlist, backend datasets, Data/Settings and calculation engine.
- Future structural changes still require explicit user instruction. Bug fixes must preserve the approved native layout.
- Application dialogs remain centered in the viewport. Native widget dialogs/popups are positioned by TradingView, including anchored menus and responsive panel visibility.
- Do not claim full TradingView website parity: native watchlist editing/favourites, chart persistence, Object Tree/Data Window and external symbol synchronization depend on supported embed capabilities.

## Widget First clarification — explicit user instruction, 2026-12-05

- If TradingView already supplies a suitable official Widget / Component, reuse it wherever possible instead of rebuilding its controls, dialogs or panels.
- Prefer the native Indicators, chart-type/timeframe selectors and watchlist. The temporary three-study picker and custom header have been removed; do not reintroduce them.
- Use only documented embed configuration/APIs. Do not manipulate cross-origin iframe contents or treat licensed Advanced Charts library APIs as free Widget APIs.
- Report a concrete unsupported capability before proposing any further integration/layout change. Keep the current working UI while awaiting direction.

## UI review status — latest user review, 2026-12-05

- Treat `docs/UI_Layout_Review.md` as the current acceptance record. The user approved the current Phase 03 workspace UI and confirmed native Snapshot export on 2026-12-05.
- Preserve all items explicitly marked approved. Limit revisions to UI-R01 through UI-R07 until the user reviews them.
- No-comment items are not approved and are not instructions to change them.
- The user specifically requests a circular Z trigger on the header, restored toolbar/panel actions, a TV-style watchlist header and discoverable research watchlist/Add entry points. These requests do not authorize breaking approved native controls or an unrelated redesign.

## Restored app actions outside native widget — user clarification

- Symbol Search target is confirmed by screenshot: native All / All sources with default results before typing, not a saved-series list.
- User confirmed the previous header/panel button inventory and instructed that buttons need not be inside TV when the widget disallows insertion. A separate external app action area is authorized for these revisions.
- Keep the native widget unobscured. Restore app actions in a narrow external column with a circular header-aligned Z trigger; preserve approved native controls and dialogs.
- Do not claim research Add edits TV's built-in list, or that placeholder command buttons are implemented. The final acceptance is recorded in the review record.

## Workspace region names / icon cleanup — latest user instruction

- Use the user's fixed region numbering: 1 Top Toolbar, 2 Drawing Toolbar, 3 Chart Canvas, 4 Main Sidebar, 5 Icon Sidebar. Reference `docs/UI_Layout_Review.md` for scope.
- The requested custom right sidebar has exactly two columns (4 main content + 5 icons). Integrate retained app buttons in 5 when implementing it; do not append another external column/rail.
- Remove functionless/redundant app rail icons. This supersedes earlier instructions to retain Planned placeholder buttons. Keep only useful working actions; Add belongs in the watchlist header/Z menu and native Snapshot remains on the native toolbar.
- The latest naming/icon-cleanup step does not itself authorize modifying approved chart/drawing/popup implementations or claim the custom 4/5 replacement is finished.

## Current authorized scope — regions 4/5 only

- Latest user instruction: “123 dont touch, only proceed to 4 5”. Replace only Main Sidebar (4) and Icon Sidebar (5).
- Disable native watchlist/details through their official configuration; leave all native toolbar/drawing/chart options and rendering logic otherwise unchanged. Do not recreate regions 1/2/3 or alter their popups.
- Region 4 is custom: Watchlist and Symbol information are mutually exclusive full-height panels, selected from region 5. Never stack details below the watchlist. The Watchlist header is user-approved and must remain unchanged. Info shows the existing official information widgets continuously, without nested tabs. Align the main-panel header to the workspace top; do not reintroduce a blank header spacer. Region 5 is its sole integrated icon column. Remove the former independent AppMenu action rail.
- Reuse the existing watchlist API/mapping, components and official info widgets. Show stored-data provenance and one-way app selection limitations; do not extract native chart data or invent live research quotes.
- Main-panel width is a device preference in LocalStorage; panel selection is temporary Zustand state. Retain narrow-screen collapse and usable overlay behaviour.
- Keep only functional rail buttons. Z aligns with the top of region 5; Add/filter/sort belong to region 4 header/popover. No redundant outer rail.
- The user approved the current replacement as part of final Phase 03 UI acceptance.

## Native sidebar follow-up

- The user authorized enabling working free native TradingView sidebar features. This supersedes the earlier instruction to disable native Watchlist and Details. Keep the verified native Watchlist, Symbol Details and Hotlists enabled. The app research panel starts collapsed and remains accessible from region 5.

## Fixed app navigation — latest user instruction

- The fixed right Icon Sidebar replaces the Z popup. Use direct navigation icons for Supercharts, Data and Settings, plus existing workspace actions on Supercharts. Region 4 remains the research panel.
