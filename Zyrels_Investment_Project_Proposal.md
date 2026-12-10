# Zyrels Investment — Project Proposal & Requirements

> Version: 1.1 | Status: Clarified specification; Phase 01 scope frozen | Theme: Light | UI reference: TradingView Supercharts

> Implementation update (2026-12-04): Phase 01 foundation implemented locally. Frontend/backend startup without credentials verified; format, lint, type checks, frontend build, 25 backend tests and 3 frontend tests passed. Live data, database/storage connectivity and future-phase functionality remain unverified and unimplemented unless stated otherwise in README.

## 1. Project overview

Zyrels Investment 是一个多资产金融研究及量化分析平台（Multi-Asset Financial Intelligence & Quantitative Research Platform）。系统以 TradingView Supercharts 风格的市场监控工作区为核心，整合行情、技术面、基本面、宏观经济、筛选、回测、预测及预报。

目标是提供可验证、可复现的研究结果，而不是自动交易或保证收益。第一版优先免费数据源、低维护成本、清晰代码及模块复用。

| Objective | Requirement |
| --- | --- |
| Market Monitoring | 监控价格、成交量及市场状态 |
| Technical Analysis | 指标、趋势、市场结构、形态、EMA Intelligence |
| Fundamental Analysis | 公司财报、财务指标及估值 |
| Market Screening | 跨资产技术面及基本面筛选 |
| Backtesting | 历史策略模拟及绩效验证 |
| Prediction | 预测明确事件发生的概率 |
| Forecasting | 预报未来价格区间及波动率 |
| Macro Intelligence | 经济数据及跨市场背景分析 |
| Evaluation | 验证策略、预测、预报及模型表现 |

## 2. Scope & priorities

| Market | Scope | Examples |
| --- | --- | --- |
| US Stocks | Initial release | NVDA, AAPL, TSLA, MSFT |
| Malaysia Stocks | Initial release | 1155.KL, 1295.KL, 1023.KL |
| Forex | Initial release | EURUSD, GBPUSD, USDJPY |
| Gold | Initial release | XAUUSD |
| Indices / ETFs | Future | S&P 500, SPY, QQQ |
| Crypto / other commodities | Future | BTCUSD, silver, crude oil |

- P0: MVP 发布前必须完成的功能，不代表 Phase 01 必须全部实现；包括基础监控、基础回测、baseline prediction 和 forecasting。
- P1: 完成基础功能后分阶段实现的研究功能。
- P2: 高级功能及未来扩展。
- Initial release 指第一版总体范围，不代表所有研究功能必须在第一轮开发完成。
- 架构支持新增资产、供应商及指标，不复制整套业务模块。
- 市场接入顺序：US Stocks（yfinance）→ Malaysia Stocks（yfinance）→ Forex（MT5）→ Gold（MT5）。先完成 US Stocks 的 Provider → Database → API → Chart → Indicator vertical slice，再复用公共架构扩展；第一版最终支持四类市场。
- 不开发 Authentication、Login、Register、User Management 或 Role Management。
- 不开发自动下单、Broker Order Execution、订阅支付、Pine Script clone 或社交交易。

## 3. Architecture

采用 Modular Monolith，不使用 Microservices。后端负责业务逻辑及数据库访问，前端负责显示与交互。

```mermaid
flowchart TD
    A[Yahoo Finance / MT5 / Twelve Data / SEC EDGAR / FRED / CSV] --> B[Data Provider Adapter]
    B --> C[Normalize / Validate / Rate Limit / Sync]
    C --> D[(Supabase PostgreSQL)]
    C --> E[Supabase Private Storage]
    D --> F[Shared Calculation Engine]
    E --> F
    F --> G[Analysis / Screener / Backtesting / Prediction / Forecasting]
    G --> H[FastAPI REST and WebSocket]
    H --> I[React Supercharts Workspace]
```

### Architectural rules

- 统一 Data Provider interface、Instrument Mapping、OHLCV schema、Data Quality validation。
- Shared Calculation Engine 统一负责 Indicators、Market Structure、Patterns、Market Regime、Statistics 及 Feature Engineering。
- Monitor、Screener、Backtesting、Prediction 和 Forecasting 复用同一套计算定义、参数及预热逻辑。
- API routes 不包含复杂业务逻辑；Service 负责业务；Repository 在需要时负责数据访问。
- 后台同步由统一 Scheduler 调度，不能因为多个页面打开而重复请求供应商。
- 大型回测、训练任务不阻塞 API；需要持久化的任务状态必须可追踪。
- 优先简单实现，不预先增加 Redis、Kafka、Kubernetes 或其他分布式基础设施。

## 4. Technology stack

### Frontend

| Category | Selected technology |
| --- | --- |
| Language | TypeScript |
| Framework / build | React + Vite |
| UI components | shadcn/ui（按需引入） |
| CSS | Tailwind CSS |
| Icons / font | Lucide React / Inter |
| Trading chart | TradingView Lightweight Charts |
| Statistical charts | Apache ECharts（按需） |
| Client state | Zustand |
| Server state / cache | TanStack Query |
| Routing | React Router |
| Panels | React Resizable Panels（按需） |
| Package manager | npm (user preference; replaces pnpm) |

不独立引入第二套 Radix UI 组件体系。shadcn/ui 所需的底层依赖可以保留。TanStack Table、React Hook Form、Zod 等仅在实际需要时引入。

### Backend & research

| Category | Selected technology |
| --- | --- |
| Language | Python |
| Web framework / server | FastAPI / Uvicorn |
| Validation / config | Pydantic / Pydantic Settings |
| ORM / driver / migration | SQLAlchemy / Psycopg / Alembic |
| External HTTP | HTTPX |
| Real-time application transport | FastAPI WebSocket |
| Scheduler | APScheduler |
| Package manager | uv |
| Data processing | Pandas, NumPy |
| Statistics | SciPy |
| Indicators | Shared Python Functions; TA-Lib 按需 |
| Backtesting | VectorBT + shared rules（回测阶段引入） |
| ML baseline | Scikit-learn |
| Forecasting | Statsmodels |
| Dataset files | PyArrow / Parquet |
| Advanced ML | XGBoost / LightGBM（后续） |
| Deep learning | PyTorch（后续） |

### Infrastructure & tools

| Category | Selected technology |
| --- | --- |
| Database | Supabase PostgreSQL |
| Object storage | Supabase Storage |
| Version control | Git / GitHub |
| IDE / development agent | VS Code / Codex |
| API testing | Swagger UI / Postman |
| DB management | DBeaver |
| Deployment | Local first; Docker 按需 |
| MT5 collector | Windows terminal + Python integration |
| Quality | ESLint, Prettier, Ruff, Pyright, TypeScript, Pytest, Vitest, Playwright, EditorConfig |

## 5. UI / UX requirements

**TradingView Supercharts is the primary UI reference.** 不采用传统 Dashboard 风格。保留 Zyrels 品牌，不复制 TradingView 专有资产或假设 Lightweight Charts 自带完整 Supercharts 功能。

```text
┌───────────────────────────────────────────────────────────────────┐
│ Zyrels Investment | Supercharts | Screener | Strategy Lab | Data │
├───────────────────────────────────────────────────────────────────┤
│ Symbol | Timeframe | Chart Type | Indicators | Replay | Undo/Redo │
├─────┬─────────────────────────────────────────────┬──────────┬────┤
│Draw │ Instrument / OHLC / Indicator legend        │Watchlist │Tool│
│Tools│                                             │          │rail│
│     │           Candlestick Chart                 │Last/Chg% │    │
│     │           EMA / drawings / signals          │          │    │
│     │           Volume / Indicator panes          │Symbol    │    │
│     │                                             │Details   │    │
│     ├─────────────────────────────────────────────┤          │    │
│     │ Date Range | Timezone | Price Scale         │          │    │
├─────┴─────────────────────────────────────────────┴──────────┴────┤
│ Analysis | Prediction | Forecast | Strategy Tester | Events      │
│ Expandable / Resizable Bottom Panel                               │
└───────────────────────────────────────────────────────────────────┘
```

| Area | Requirements |
| --- | --- |
| Global navigation | Supercharts, Screener, Strategy Lab, Data, Settings |
| Top toolbar | Symbol Search, Timeframe, Chart Type, Indicators, Replay, Undo/Redo, fullscreen |
| Left toolbar | Crosshair, trend line, horizontal line, measurement, drawing removal |
| Main chart | Candlesticks, OHLC legend, volume, indicator overlay/panes, axes, crosshair, zoom/pan |
| Right panel | Watchlist, symbol details, asset-specific insight |
| Right tool rail | Watchlist, Alerts, Economic Calendar, other tools as implemented |
| Bottom chart toolbar | 1D/5D/1M/3M/6M/YTD/1Y/All ranges, timezone, price scale |
| Bottom research panel | Analysis, Prediction, Forecast, Strategy Tester, Events |

### Design rules

- Light theme only initially: white surfaces, thin gray borders, compact controls, minimal shadows and rounding.
- Chart First: chart occupies the largest workspace; right and bottom panels collapsible/resizable.
- Default bottom panel collapsed or compact; fullscreen chart available.
- Desktop first; adapt to smaller screens without making the chart unusable.
- One shared selected instrument and timeframe across chart, analysis and relevant panels.
- Stock fundamentals visible for stocks only; asset-specific data and units correctly labeled.
- Clear loading, empty, error, disabled and stale-data states; no fabricated live status.
- Keyboard accessible controls, tooltips, readable text, adequate contrast; do not rely solely on color.
- Reuse existing shadcn/ui and shared components. Avoid redundant UI libraries.
- Lightweight Charts is a chart library; drawing tools, replay, surrounding UI and custom overlays require implementation.

Suggested light palette: background `#FFFFFF`, secondary `#F8FAFC`, borders `#E2E8F0`, text `#0F172A`, muted `#64748B`, active `#2962FF`, bullish `#089981`, bearish `#EF5350`. Palette is a proposed design token set, not fixed external branding.

## 6. Functional requirements

### FR-01 — Market Monitor

| ID | Requirement | Priority |
| --- | --- | --- |
| MM01 | Symbol search | P0 |
| MM02 | Multi-asset support | P0 |
| MM03 | Candlestick chart | P0 |
| MM04 | Timeframe switching | P0 |
| MM05 | Historical data loading / lazy loading | P0 |
| MM06 | Latest price update | P0 |
| MM07 | Crosshair, zoom, pan | P0 |
| MM08 | Volume chart (when available) | P0 |
| MM09 | Indicator management | P0 |
| MM10 | Basic drawing tools | P0 |
| MM11 | Data source, delay and last update | P0 |
| MM12 | Market open / closed / unavailable status | P0 |
| MM13 | Historical replay | P1 |
| MM14 | Signal markers | P1 |
| MM15 | Baseline forecast overlay | P0 / Phase 09 |
| MM16 | Multi-chart layout | P2 |
| MM17 | Save / restore chart layout | P0 |

Timeframes: 1m, 5m, 15m, 30m, 1H, 2H, 4H, 1D, 1W, 1M. Availability depends on provider coverage and session-aligned aggregation. Display consistent timeframes and units; do not synthesize unavailable history silently.

### Drawing tools — MVP requirements

P0: Crosshair、Trend Line、Horizontal Line、Measurement/Ruler，以及 Drawing 的 Select、Move、Edit、Delete、Save 和 Undo/Redo。Trend Line 和 Horizontal Line 持久化保存；Measurement 默认为临时工具，不要求保存。Drawings 使用实际 Time + Price Coordinates，不能使用屏幕 Pixel Coordinates；缩放、拖动或切换 Timeframe 后应保持正确定位。Undo/Redo 仅覆盖当前操作 Session，不持久化操作历史。

P1: Drawing Color、Line Style/Width、Lock Drawing、Hide All Drawings。P2: Fibonacci Retracement、Rectangle/Channel、Text Annotation。

### FR-02 — Watchlist

| ID | Requirement | Priority |
| --- | --- | --- |
| WL01 | Add / remove symbol | P0 |
| WL02 | Click symbol to open chart | P0 |
| WL03 | Last price, change, change % | P0 |
| WL04 | Persist watchlist | P0 |
| WL05 | Search and sort | P0 |
| WL06 | Multiple watchlists | P1 |
| WL07 | Group by asset class | P1 |
| WL08 | Drag and drop reordering | P1 |
| WL09 | Market signal indicator | P1 |

### FR-03 — Technical Indicators

| Category | Indicators |
| --- | --- |
| Trend | EMA, SMA, ADX |
| Momentum | RSI, MACD, Stochastic, ROC |
| Volatility | ATR, Bollinger Bands |
| Volume | Volume, OBV, VWAP (where data is appropriate) |
| Support / Resistance | Pivot Points, Swing Levels |
| Custom | EMA Flip, Compression, Expansion |

EMA defaults: 5, 10, 20, 50, 100, 200. Parameters configurable. Start with EMA, SMA, RSI, MACD, ATR, Volume and add other indicators incrementally. Define warm-up, missing-data treatment and price basis. Forex tick volume is not exchange-traded volume.

### FR-04 — Market Structure Analysis

| ID | Requirement |
| --- | --- |
| MS01 | Higher High (HH) |
| MS02 | Higher Low (HL) |
| MS03 | Lower High (LH) |
| MS04 | Lower Low (LL) |
| MS05 | Break of Structure (BOS) |
| MS06 | Change of Character (CHoCH) |
| MS07 | Support & Resistance |
| MS08 | Trendline detection |
| MS09 | Breakout and false breakout |
| MS10 | Liquidity sweep detection |
| MS11 | Multi-timeframe alignment |

每种结构必须有明确、可重复的规则。Swing Point 等依赖未来 K 线确认的特征，必须记录确认时间并避免回测中的提前使用。

### FR-05 — Pattern Recognition

- Candlestick: Engulfing, Pin Bar, Doji, Hammer.
- Reversal: Double Top/Bottom, Head & Shoulders.
- Continuation: Flag, Triangle, Wedge.
- Divergence: RSI / MACD Divergence.
- EMA patterns: Crossover, Flip, Compression, Expansion.

输出结构化事件供图表、筛选、回测及预测复用。复杂形态后续实现。

### FR-06 — EMA Intelligence

识别 bearish alignment、compression、EMA flip、bullish expansion、exhaustion，以及反方向的对应状态。

| Feature | Requirement |
| --- | --- |
| Crossover sequence | EMA5 与 EMA10/20/50/100/200 的穿越顺序及时间 |
| EMA slope | 计算均线方向及变化 |
| EMA distance | 衡量压缩和扩张，必要时按 ATR 或价格归一化 |
| Price-to-EMA distance | 衡量价格偏离 |
| Flip duration | 穿越序列完成所需时间 |
| Alignment | 多头 / 空头 / 混合排列 |
| Failed flip | 根据明确规则识别失败 |
| MTF alignment | 不同周期之间的关系 |
| Historical success rate | 按目标、时间范围、样本量统计结果 |

EMA Flip 不等同于确定反转；成功条件必须可配置并以历史验证支持。

### FR-07 — Market Regime Detection

识别 Bullish Trend、Bearish Trend、Sideways、High/Low Volatility、Compression、Breakout、Potential Reversal、Exhaustion。趋势与波动状态可并存；不强行归类为单一标签。规则或模型需保存版本。

### FR-08 — Fundamental Analysis

适用于股票，按数据可得性显示：

- Income Statement、Balance Sheet、Cash Flow。
- Revenue、Revenue Growth、Net Income、Profit Margin、EPS。
- Debt、Cash、Debt-to-Equity、Operating Cash Flow、Free Cash Flow。
- P/E、P/B、P/S、PEG、EV/EBITDA、ROE、ROA。
- Dividend Yield、Payout Ratio、Dividend、Stock Split、Earnings。
- DCF、Sector / Peer Comparison 后续扩展。

财务数据保留报告期、发布日期、币种、来源和修订信息。不得将后来发布的财务数据提前用于回测。缺失或不可计算指标显示 N/A，不填造数值。

### FR-09 — Macro Intelligence

CPI、PPI、Interest Rate、GDP、Unemployment、NFP、PMI、Treasury Yield、Dollar Index、FED/BNM 等央行事件。主要通过 FRED 及官方机构获取。Economic Calendar 的实际值、预期值及前值需独立验证来源；宏观数据的发布日期和修订版本应与研究时间对齐。

### FR-10 — Market Screener

支持 market、timeframe、trend、EMA status、RSI、price、volume、volatility 等技术筛选；逐步增加市值、估值、增长、财务指标及预测概率筛选。结果支持搜索、排序及点击打开对应图表。显示筛选范围、数据时间、缺失数据，免费 API 阶段仅筛选已同步的资产池，不承诺全市场实时扫描。

### FR-11 — Strategy Lab

- Create/edit strategy; entry and exit conditions.
- Indicator parameters, instrument, timeframe, date range.
- Stop Loss: fixed / ATR / structure; Take Profit: fixed / reward-risk / dynamic.
- Position sizing, transaction cost assumptions, strategy versions and comparisons.
- 初期参数化策略，不开发 Pine Script clone。

### FR-12 — Backtesting

Historical simulation、date range、initial capital、commission、spread、slippage、trade history、entry/exit chart markers、equity curve、drawdown curve、strategy comparison、export results。

Performance metrics: Net Profit, Total Return, Win Rate, Profit Factor, Maximum Drawdown, realized Risk Reward, Expectancy, Sharpe Ratio, Sortino Ratio, Total Trades, Maximum Consecutive Losses, Average Holding Period.

Validation rules:

- 明确执行时点（例如收盘确认、下一可成交价格），避免 Look-ahead Bias。
- 考虑手续费、买卖价差、滑点、资产交易时段、复权、公司事件及退市资产覆盖限制。
- 同根 K 线同时触及止损/止盈时采用明确、保守的执行规则，或使用更细粒度数据。
- 记录策略版本、数据版本、参数、费用假设和结果。
- 按时间划分训练/测试；使用 out-of-sample / walk-forward，防止过拟合和数据泄漏。

### FR-13 — Prediction Engine

预测目标为 Price Direction（Up/Down/Neutral）、Trend Continuation、Trend Reversal、Breakout、S/R Break、EMA Flip Success、Target Hit、Volatility Change。

每次预测记录 instrument、timeframe、as-of time、target definition、horizon、probability、model version、input dataset version、actual outcome 和 evaluation status。显示实际验证样本量和表现；未校准的分数不得当作概率。初期采用规则、历史统计及 Scikit-learn baseline，逐步比较更高级模型。

### FR-14 — Forecasting Engine

Price Forecast、Price Range、Volatility Forecast、Trend Forecast、Potential S/R、Bullish/Base/Bearish Scenarios。

支持未来 N 根 K 线、1H、4H、1D、1W 等 horizon；与交易日历对齐。图表区分历史数据与未来预报，显示预测生成时间、模型版本和经验证的不确定性区间。不得把预测区间描述为保证范围。

### FR-15 — Model Evaluation

Model Versioning、Training History、Dataset Tracking、Out-of-Sample Testing、Walk-Forward Validation、Prediction Outcome Tracking、Accuracy、Probability Calibration、Forecast Error（MAE/RMSE）、Model Comparison、Model Drift。

对分类模型同时记录适合任务的 baseline、precision/recall 或 Brier score 等指标；对区间预报记录覆盖率。验证样本不足时明确提示。

### FR-16 — Alerts & Events

Price Alert、EMA Crossover/Flip、RSI、BOS/CHoCH、Pattern、Breakout、Prediction、Economic Event、Data Failure。初期内部通知，后续 Telegram/Email。统一事件记录，防止重复触发，事件可定位到相应图表时间。

### FR-17 — Data Management

Provider Management、Provider Health、API Usage、Instrument Mapping、Automatic/Manual Sync、CSV/Parquet Import、Export、Missing/Duplicate/Stale Data Detection、Data Quality Logs、DB/Storage Usage、Retention Management。显示实际状态而非模拟成功信息；同步失败可重试并记录原因。

### FR-18 — System Settings

Appearance、Chart Colors、Default Symbol/Timeframe、Indicator Parameters、Provider Enable/Disable、Monitoring Frequency、Timezone、Retention、Backtest Defaults、Model/Horizon、Log Level。敏感凭证仅保存在后端环境变量，不展示给前端。

## 7. Data providers

| Provider | Purpose | Credential | Priority |
| --- | --- | --- | --- |
| Yahoo Finance / yfinance | US/Malaysia stocks, historical research, selected FX | None | P0 |
| MetaTrader 5 | Forex / XAUUSD broker quotes, candles, ticks | Demo account + terminal | P0 |
| Twelve Data | Supplemental market data | API key | P0 |
| CSV / Parquet | Authorized imported history | None | P0 |
| SEC EDGAR | Official US company filings | Identifying User-Agent | P1 |
| FRED | Macro observations | API key | P1 |
| Bursa Malaysia / authorized source | Malaysia filings/market data | Depends on source | P1 |
| News API | News & sentiment | TBD | P2 |

Official references: [yfinance](https://ranaroussi.github.io/yfinance/), [MT5 Python](https://www.mql5.com/en/docs/python_metatrader5), [Twelve Data](https://twelvedata.com/), [SEC EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces), [FRED](https://fred.stlouisfed.org/docs/api/), [Bursa Malaysia](https://www.bursamalaysia.com/).

### Provider requirements

#### Default provider priority

| Market / Data | Primary | Secondary | Manual import |
| --- | --- | --- | --- |
| US Stocks | yfinance | Twelve Data | CSV / Parquet |
| Malaysia Stocks | yfinance | 待验证的授权数据源 | CSV / Parquet |
| Forex | MT5 | Twelve Data | CSV / Parquet |
| Gold | MT5 | 待验证的 XAUUSD 数据源 | CSV / Parquet |
| US Fundamentals | SEC EDGAR | yfinance | CSV |
| Malaysia Fundamentals | Bursa Malaysia 公告 | — | CSV |
| Macro | FRED | 官方经济数据 | CSV |

每个 Instrument 支持多个 Provider Mapping。默认选择 Primary；用户可在 Symbol Details 或 Data Settings 手动切换。Primary 不可用时显示错误或最后可用数据，并标记时效。不得静默切换 Provider 或直接拼接不同供应商的历史 K 线。切换后重新加载对应行情和指标；图表明确显示当前 Provider、Price Basis、Market Status、Last Update。Secondary 的实际覆盖及授权在对应阶段验证。

- Free-first; verify actual coverage, quota, latency, historical limits, data licensing and permitted storage before production usage.
- OHLCV, quotes, symbol search, exchange, currency, market hours, corporate actions; Bid/Ask and spread for FX/Gold; ticks only as needed.
- Do not assume Yahoo is guaranteed real-time or authorized for all commercial use.
- MT5 requires a running compatible terminal; broker data/symbol suffixes and history may vary. Prefer demo account; no trade execution.
- XAUUSD spot/CFD and GC gold futures are distinct instruments and cannot be combined silently.
- Fallback only when instrument, price basis and data semantics match. Preserve source lineage and label provider changes.

| Internal symbol (illustrative) | Yahoo | MT5 | Twelve Data |
| --- | --- | --- | --- |
| US:AAPL | AAPL | Broker dependent | AAPL |
| US:NVDA | NVDA | Broker dependent | NVDA |
| MY:1155 | 1155.KL | TBD | Verify |
| FX:EURUSD | EURUSD=X | Broker mapping | EUR/USD |
| FX:GBPUSD | GBPUSD=X | Broker mapping | GBP/USD |
| METAL:XAUUSD | Verify | Broker mapping | Verify |
| FUT:GC | GC=F | Broker dependent | Verify |

## 8. Market monitoring & data quality

### Price basis and corporate actions

| Price basis | Usage |
| --- | --- |
| Raw | 原始成交价格、历史成交模拟 |
| Split-Adjusted | 默认股票历史图表及技术指标，不包含股息调整 |
| Total-Return Adjusted | 长期投资收益研究 |
| Bid | Forex / Gold 默认图表，取决于 Provider 实际能力 |
| Ask | 买入成交模拟 |
| Mid | 可选统计研究 |

默认股票技术指标使用 Split-Adjusted。若供应商无法提供真正的 Split-Adjusted 数据，必须明确标记实际类型，不能错误标记。不得混用不同 Price Basis。回测成交与资金计算必须使用一致的实际价格和公司行动记录，股票拆分正确调整持仓数量及成本，股息按策略配置计入收益。模型训练及回测记录 Price Basis；数据库保留 `price_basis`、`provider_id` 和公司行动记录。

### Trading sessions and timezone

| Market | Default session | Session timezone |
| --- | --- | --- |
| US Stocks | Regular Trading Hours | America/New_York |
| Malaysia Stocks | Bursa Trading Sessions | Asia/Kuala_Lumpur |
| Forex | Broker-native Trading Session | Provider-specific |
| Gold | Broker-native Trading Session | Provider-specific |

美股默认关闭 Pre-market / After-hours；Extended Hours 为可选功能，必须正确处理 DST、节假日及提前收盘。Forex/Gold 使用所选 Broker 原生切分，D1、W1、H4 等保持 Provider 一致，不假设不同 Broker 日线起点相同，休市不生成虚假 K 线。

Database timestamps 与 Backend processing 使用 UTC；UI 默认 Asia/Kuala_Lumpur，Chart display timezone 可切换。Candle aggregation 依对应市场及 Provider Session，显示时区切换不得改变原有 K 线。

### Monitoring targets

| Market | Active chart target | Watchlist target | Background |
| --- | --- | --- | --- |
| US Stocks | 1–5 min | 15 min | Daily |
| Malaysia Stocks | 5–15 min | 30 min | Daily |
| Forex | 1–5 sec | 1 min | 15 min |
| Gold | 1–5 sec | 1 min | 15 min |
| Fundamentals | On demand | Daily check | Release-based |
| Macro | On demand | Scheduled check | Release-based |

These are scheduling targets, not data-provider latency guarantees. Rate limits, market sessions, holidays and provider entitlement take precedence.

- Rate limiter, request queue, cache, bounded retry/backoff, timeout, provider health.
- Incremental sync, idempotent upsert, duplicate detection, missing candle checks, UTC timestamps, session-aligned aggregation.
- Validate OHLC relationships, timestamp order, volume semantics, currency and adjustment type.
- Distinguish open and closed bars; late corrections handled explicitly.
- Display source, last quote time, last successful sync, live/delayed/stale/unavailable status; stop generating new predictions on unsuitable data.
- Avoid background polling when market is closed, except necessary recovery/corrections.
- Twelve Data example configuration: 8 credits/minute, 800/day; verify actual account and endpoint costs. Do not treat these values as permanently guaranteed.

## 9. Supabase requirements

Use only PostgreSQL Database and Storage. No Supabase Auth, Realtime, Edge Functions, Cron, Queues, Vault or vector database in initial scope. Direct DB connection via SQLAlchemy/Psycopg; Storage via backend Supabase SDK. Do not expose business tables through public Data API access.

| Configuration | Value |
| --- | --- |
| Table prefix | `zyinv_` |
| Storage provider | Supabase only |
| Bucket | `zyinv-storage` |
| Bucket access | Private |
| Backend DB management | SQLAlchemy + Alembic |
| Frontend access | FastAPI only |

```text
zyinv-storage/
├── datasets/
│   ├── us-stocks/
│   ├── my-stocks/
│   ├── forex/
│   └── gold/
├── models/
│   ├── prediction/
│   └── forecasting/
├── backtesting/
├── reports/
└── imports/
```

### Single-user persistence

系统采用 Single-User Shared Configuration，不创建虚拟 User ID 或 Users Table；不同设备连接同一个 Backend 时共享业务配置。

| Data | Persistence |
| --- | --- |
| Watchlists / Items | PostgreSQL |
| Indicator Settings / Chart Layouts / Saved Drawings | PostgreSQL |
| Strategy Settings / Application Settings | PostgreSQL |
| Sidebar Width / Panel Height | Browser LocalStorage |
| Temporary UI State | Zustand |
| API Response Cache | TanStack Query |
| API Credentials | Backend `.env` |
| Historical Dataset Files / Trained Models | Supabase Private Storage |

业务数据存 Database，设备相关 UI 偏好存 Browser。常用结构化 K 线的数据库存储规则保持如下。

### Retention policy

PostgreSQL stores structured records and frequently queried candles; private Storage contains permitted historical Parquet, training datasets, model files, large backtest artifacts and reports. Use configurable retention and archive verification before deletion. Suggested starting targets: M1 7 days, M5 30 days, M15 90 days; H1/H4 and D1/W1 according to capacity and licensing. Do not persist all tick history by default. No Cloudflare R2 integration initially.

## 10. Proposed database design

The following 33 business tables are a proposed inventory, created only when required by the corresponding phase.

| Module | Tables |
| --- | --- |
| Market | `zyinv_instruments`, `zyinv_exchanges`, `zyinv_instrument_mappings`, `zyinv_market_candles`, `zyinv_market_quotes` |
| Provider | `zyinv_data_providers`, `zyinv_data_sync_jobs`, `zyinv_data_sync_logs`, `zyinv_api_usage`, `zyinv_data_quality_logs` |
| Fundamental | `zyinv_companies`, `zyinv_financial_statements`, `zyinv_corporate_actions` |
| Macro | `zyinv_macro_series`, `zyinv_macro_observations`, `zyinv_economic_events` |
| Watchlist | `zyinv_watchlists`, `zyinv_watchlist_items` |
| Analysis | `zyinv_market_signals`, `zyinv_market_regimes` |
| Strategy | `zyinv_strategies`, `zyinv_strategy_versions` |
| Backtesting | `zyinv_backtest_runs`, `zyinv_backtest_trades` |
| Prediction | `zyinv_predictions`, `zyinv_prediction_outcomes` |
| Forecast | `zyinv_forecasts` |
| ML | `zyinv_models`, `zyinv_model_evaluations` |
| System | `zyinv_alerts`, `zyinv_settings`, `zyinv_chart_layouts`, `zyinv_chart_drawings` |

### Example candle schema

| Column | Proposed type / purpose |
| --- | --- |
| id | BIGINT primary key |
| instrument_id | BIGINT FK |
| provider_id | BIGINT FK |
| timeframe | VARCHAR / validated canonical interval |
| open_time | TIMESTAMPTZ |
| open_price, high_price, low_price, close_price | NUMERIC with suitable precision |
| volume | NUMERIC nullable when unavailable |
| price_basis | VARCHAR NOT NULL; validated Raw / Split-Adjusted / Total-Return Adjusted / Bid / Ask / Mid semantics |
| is_closed | BOOLEAN |
| created_at, updated_at | TIMESTAMPTZ |

```sql
UNIQUE (
    instrument_id,
    provider_id,
    timeframe,
    price_basis,
    open_time
)
```

Use foreign keys, suitable composite indexes based on query patterns, meaningful constraints, transaction-safe updates, migration management, UTC timestamps, and instrument identity independent of provider symbol. Preserve provider and adjustment provenance. Define actual schema and migrations during implementation; the table inventory is not an executed migration.

## 11. Project structure

```text
zyrels-investment/
├── AGENTS.md
├── README.md
├── .editorconfig
├── .gitignore
├── frontend/
│   ├── .env
│   ├── package.json
│   └── src/
│       ├── components/
│       │   ├── ui/
│       │   ├── common/
│       │   ├── charts/
│       │   └── layout/
│       ├── features/
│       │   ├── market/
│       │   ├── watchlist/
│       │   ├── screener/
│       │   ├── analysis/
│       │   ├── fundamentals/
│       │   ├── strategies/
│       │   ├── backtesting/
│       │   ├── prediction/
│       │   ├── forecasting/
│       │   └── data-management/
│       ├── hooks/
│       ├── services/
│       ├── stores/
│       ├── types/
│       ├── constants/
│       ├── utils/
│       └── pages/
├── backend/
│   ├── .env
│   ├── pyproject.toml
│   ├── app/
│   │   ├── core/
│   │   ├── common/
│   │   ├── providers/
│   │   ├── engine/
│   │   │   ├── indicators/
│   │   │   ├── structure/
│   │   │   ├── patterns/
│   │   │   ├── statistics/
│   │   │   └── features/
│   │   ├── modules/
│   │   │   ├── market/
│   │   │   ├── watchlist/
│   │   │   ├── screener/
│   │   │   ├── analysis/
│   │   │   ├── fundamentals/
│   │   │   ├── macro/
│   │   │   ├── backtesting/
│   │   │   ├── prediction/
│   │   │   └── forecasting/
│   │   ├── storage/
│   │   ├── tasks/
│   │   └── main.py
│   ├── migrations/
│   └── tests/
└── docs/
    ├── PROJECT_PROPOSAL.md
    ├── REQUIREMENTS.md
    ├── ARCHITECTURE.md
    ├── DATABASE_DESIGN.md
    ├── UI_GUIDELINES.md
    ├── CODING_STANDARDS.md
    ├── DATA_PROVIDERS.md
    └── DEVELOPMENT_ROADMAP.md
```

This is a target structure, not a requirement to create empty directories. Use feature-based modules; create router/service/repository/models/schemas only when needed. Keep one authoritative definition of each business rule.

## 12. Coding standards (mandatory)

**Clean Code, Not Short Code. Reusable, Not Over-engineered.**

- DRY: inspect existing modules before creating new functions/components; reuse or refactor actual duplicate logic.
- KISS, YAGNI, SRP: keep functions focused, avoid unnecessary abstraction and dependencies.
- Clear naming; use meaningful names instead of unexplained abbreviations or magic numbers.
- Clean format and necessary line breaks. Do not compress complex logic into one line; do not add meaningless blank lines.
- Separate UI, business logic, data access, provider integration and calculations.
- TypeScript types and Python type hints; avoid unnecessary `any` and unvalidated provider responses.
- Centralize configuration, API clients, timeframes, indicators, theme tokens, errors and validation rules where appropriate.
- Do not duplicate shared calculations between frontend and backend. Use API schemas as contracts.
- Remove dead code, unused imports and unused dependencies; comments explain why, not obvious statements.
- Follow existing conventions; avoid unrelated refactoring during a task.
- Add tests for critical algorithms, provider adapters, market/timezone logic and execution assumptions.
- Run format, lint, type check and relevant tests before considering a change complete. Report what was not run.

| Language | Indentation | Suggested line length | Formatter |
| --- | --- | --- | --- |
| TypeScript/TSX | 2 spaces | 100 | Prettier |
| Python | 4 spaces | 88 | Ruff |
| SQL | 4 spaces | Readable | Consistent style |
| JSON | 2 spaces | Readable | Prettier |

| Item | Convention | Example |
| --- | --- | --- |
| Python functions/variables | snake_case | `calculate_ema` |
| Python classes | PascalCase | `MarketService` |
| React components | PascalCase | `MarketChart` |
| TS functions/hooks | camelCase | `fetchMarketData`, `useMarketData` |
| Constants | UPPER_SNAKE_CASE | `DEFAULT_TIMEFRAME` |
| Database tables | snake_case + prefix | `zyinv_market_candles` |
| Database columns | snake_case | `instrument_id` |
| API paths | kebab-case | `/api/v1/market-data` |
| Environment variables | UPPER_SNAKE_CASE | `DATABASE_URL` |
| Storage bucket | kebab-case | `zyinv-storage` |

Example of reusable indicator code (illustrative):

```python
EMA_PERIODS = (5, 10, 20, 50, 100, 200)


def calculate_ema(prices: pd.Series, period: int) -> pd.Series:
    return prices.ewm(
        span=period,
        adjust=False,
    ).mean()
```

Production implementations must define warm-up and missing-data semantics, validate period and avoid future-data leakage. Do not create separate `calculate_ema5`, `calculate_ema10` functions. Configure periods and reuse the shared function.

## 13. Non-functional requirements

| ID | Category | Requirement |
| --- | --- | --- |
| NFR01 | Performance | No redundant requests or calculations |
| NFR02 | Scalability | Add markets/providers/indicators through shared contracts |
| NFR03 | Maintainability | Modular, reusable, clean code |
| NFR04 | Reliability | Retry, recovery, idempotent sync |
| NFR05 | Data Accuracy | Validate source, data and calculations |
| NFR06 | Security | Private data and backend-only secrets |
| NFR07 | Storage Efficiency | Retention and authorized Parquet archive |
| NFR08 | Usability | TradingView-style chart-first workflow |
| NFR09 | Observability | Structured logs, provider and job status |
| NFR10 | Testability | Unit, integration, E2E tests |
| NFR11 | Reproducibility | Dataset/model/strategy versioning |
| NFR12 | Timezone | UTC storage; configurable display timezone |
| NFR13 | Cost Efficiency | Free-first, resource-conscious |
| NFR14 | Accessibility | Contrast, keyboard operation, labels |
| NFR15 | Licensing | Respect provider data-use/storage restrictions |

Suggested performance targets (not measured): cached initial chart ≤ 2s, cached symbol switch ≤ 500ms, common indicator update ≤ 200ms on defined dataset size, initial chart 500–1,000 candles. Lazy load earlier data and update existing chart series instead of recreating the chart. Benchmark on target hardware and document limits.

## 14. Security requirements

- No application Auth / User Management. Single-user local research application by default.
- Bind backend to `127.0.0.1`; restrict CORS to intended origins. CORS alone is not authentication.
- Do not deploy an unprotected backend to the public internet. Add network/access protection before remote deployment.
- Keep Supabase business data and bucket private; verify grants/RLS and public API exposure even without Supabase Auth integration.
- Backend-only database credentials and Storage secret key; do not expose in VITE variables, browser responses, logs or committed files.
- Use parameterized SQL, validation, least-privilege DB permissions where practical, safe file handling and bounded workloads.
- Never load untrusted serialized model files. Validate imports and file types.
- Use local `.env` files only; never commit `.env` or credentials.

## 15. Environment configuration

Backend `.env` configuration reference (local file, Git ignored; adapt to actual Settings schema):

```dotenv
# Application
APP_NAME="Zyrels Investment"
APP_ENV=development
APP_HOST=127.0.0.1
APP_PORT=8000
APP_TIMEZONE=Asia/Kuala_Lumpur
CORS_ORIGINS='["http://localhost:5173","http://127.0.0.1:5173"]'

# Supabase PostgreSQL
DATABASE_URL=
DB_TABLE_PREFIX=zyinv_

# Supabase Storage
SUPABASE_URL=
SUPABASE_SECRET_KEY=
SUPABASE_STORAGE_BUCKET=zyinv-storage

# Yahoo Finance
YFINANCE_ENABLED=false

# Twelve Data
TWELVE_DATA_ENABLED=false
TWELVE_DATA_API_KEY=
TWELVE_DATA_MINUTE_LIMIT=8
TWELVE_DATA_DAILY_LIMIT=800

# MetaTrader 5
MT5_ENABLED=false
MT5_TERMINAL_PATH=
MT5_LOGIN=
MT5_PASSWORD=
MT5_SERVER=

# SEC EDGAR
SEC_EDGAR_ENABLED=false
SEC_EDGAR_USER_AGENT=

# FRED
FRED_ENABLED=false
FRED_API_KEY=

# Monitoring (seconds)
BACKGROUND_SYNC_ENABLED=false
US_STOCK_ACTIVE_REFRESH_SECONDS=300
MY_STOCK_ACTIVE_REFRESH_SECONDS=900
FOREX_ACTIVE_REFRESH_SECONDS=5
GOLD_ACTIVE_REFRESH_SECONDS=5
STOCK_WATCHLIST_REFRESH_SECONDS=900
MY_STOCK_WATCHLIST_REFRESH_SECONDS=1800
FX_WATCHLIST_REFRESH_SECONDS=60

# Retention (days)
M1_RETENTION_DAYS=7
M5_RETENTION_DAYS=30
M15_RETENTION_DAYS=90

# Logging
LOG_LEVEL=INFO
```

Frontend `.env` configuration reference (local file, Git ignored):

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_WS_URL=ws://127.0.0.1:8000/ws
```

Centralize environment loading via Pydantic Settings. Validate credentials only for enabled providers; missing credentials must produce a component configuration status without preventing application startup. No Auth, R2, publishable/anon key, unused OpenAI or FMP configuration required. Do not overwrite a populated local `.env` during development.

### Startup without credentials

即使 Supabase 或 Provider 尚未配置，Frontend、Backend、Settings、Data Management 仍须正常启动及访问；Chart Workspace 显示 Empty State。Database / Storage 功能显示 Configuration Required，Provider 按实际情况显示 Disabled / Not Configured / API Key Required / Not Connected，不能虚构连接成功。Backtesting / Prediction 在数据不足时禁用；不引入 SQLite 作为未配置数据库的替代。

Backend 提供 `GET /api/v1/health`、`GET /api/v1/system/status`、`GET /api/v1/providers/status`，区分应用本身运行状态和外部依赖状态。可选显式 Demo Mode，模拟行情必须明确标记。

## 16. Development roadmap & acceptance gates

| Phase | Priority | Deliverable | Minimum acceptance gate |
| --- | --- | --- | --- |
| 01 | P0 | Project Foundation: scaffold, coding standards, TradingView UI shell, configuration, health APIs, Supabase connection layer | 无凭证可启动；Frontend/Backend 可运行；Lint、Format、Type Check 通过 |
| 02 | P0 | Data Infrastructure: US Stocks provider, migrations, symbol mapping, OHLCV, CSV/Parquet import, validation, incremental sync | 可获取或导入历史行情；重复同步不产生重复记录；异常数据可识别及记录 |
| 03 | P0 | Market Monitor: real candles, watchlist, timeframes, basic indicators/drawings; sequentially add Malaysia Stocks, Forex, Gold | 四类市场共用图表接口；交互正常；Provider/延迟状态准确；保存配置可恢复 |
| 04 | P0 / P1 | Technical Intelligence: extend shared engine, EMA Intelligence, structure, patterns, regimes | 已实现算法有规格及测试；Chart、Analysis、Backtesting 复用同一计算逻辑 |
| 05 | P0 | Strategy & Backtesting: parameterized strategies, costs, trades, equity/drawdown, metrics | 相同数据/参数/策略版本结果可复现；无未来数据泄漏；成本计算正确 |
| 06 | P1 | Fundamental & Macro: SEC EDGAR, Malaysia fundamentals, FRED, financial/economic metrics | 来源及实际发布时间可追踪；财务指标计算正确 |
| 07 | P1 | Market Screener: cross-asset technical/fundamental filters | 与共享引擎一致；标记数据时效；symbol-to-chart 可用 |
| 08 | P0 | Prediction Engine: baseline statistical model, probabilities, versions, outcome tracking | 时间序列样本外验证；结果可与实际比较；未校准分数不当作概率 |
| 09 | P0 | Forecasting Engine: baseline price ranges, volatility forecast, overlay | Horizon 对齐；不确定性区间；可评估历史误差 |
| 10 | P0 | Optimization & Release: integration tests, performance audit, security review, cleanup | 全部 MVP P0 验收通过；无阻塞问题；文档及启动方式完整 |

Phase order is a recommended implementation sequence. Do not install all future dependencies during Phase 01. A prototype with mock data must label it explicitly; a button without implemented behavior must be disabled or marked planned.

Shared Calculation Engine 的基础接口及基本指标在首次使用时建立；Phase 04 扩展复杂研究算法，不要求 Phase 03 重复实现指标。Phase-level priority 不表示该阶段所有高级算法都自动成为 P0；具体算法按其规格确定。

Connection maintenance: MT5 terminal MCP now has an explicit authenticated, read-only handshake check. Broker login and market-data verification remain pending.

### Phase 02 implementation checklist

- [x] Initial Alembic revision for exchanges, instruments, provider symbol mappings and source-attributed OHLCV.
- [x] US Stocks daily yfinance fetch, exchange validation and provider mapping through sync API.
- [x] Explicit historical range sync and API readback, with transaction-safe idempotent upsert.
- [x] Shared DataProvider search/history adapter for US daily equities and full stored-range split refresh. Additional monitor intervals remain Phase 03 scope.
- [x] Manual Yahoo history extension refreshes the stored/requested union atomically to preserve split-adjustment consistency.
- [x] Watermark-based manual incremental sync with full-range adjustment revalidation, exchange-calendar missing-session checks and persisted sync job/failure logs.
- [x] CSV/Parquet API import with column mapping, timezone validation, row counts, duplicate detection, source isolation, quality logs and readback.
- [x] Data page sync/import controls, row-count feedback, operation history and quality-log query API.

Phase 02 verification: real Yahoo/PostgreSQL history and repeated incremental sync passed; isolated CSV/Parquet, quality and failed-job checks passed. Data page component tests passed. Later in-app browser verification passed for Data controls and the first chart slice, including timezone display and narrow-screen panel behavior. Remaining Phase 03 features are still planned.

### CSV / Parquet import — Phase 02 acceptance

| ID | Acceptance criterion |
| --- | --- |
| IMP01 | 支持 CSV 和 Parquet |
| IMP02 | 支持 Symbol、Timeframe、Timestamp Mapping |
| IMP03 | 验证 OHLCV 格式及数值 |
| IMP04 | 依据明确的来源时区转换为 UTC；时区不明确时要求提供，不能静默猜测 |
| IMP05 | 检查重复 K 线 |
| IMP06 | 显示成功及失败数量 |
| IMP07 | 保留来源 |
| IMP08 | 导入后可通过 API 读取 |
| IMP09 | 相同文件重复导入不产生重复数据 |
| IMP10 | 不允许无提示覆盖其他 Provider 数据 |

### Workspace chrome update — explicit user instruction, 2026-12-05

- [x] Remove application header/footer and persistent planned-feature footer controls; preserve chart space.
- [x] Compact native popup navigation with only Supercharts, Data and Settings; functional workspace actions stay on the right rail.
- [x] Center application dialogs in the viewport. TradingView-owned dialogs remain controlled and centered by its chart iframe.
- [x] Final navigation/layout verification: 19 frontend tests, formatting/lint/type checks/build; browser confirmed popup routes/Escape and app modal centering (0px horizontal/vertical offset). Drawing/layout persistence remains user-deferred.

### Region 4 separate tabs / header refinement — 2026-12-05

- [x] Reuse SymbolDetails with a compact lower-panel mode: separate Details/Technicals tabs, only one official widget at a time, keyboard tab navigation and bounded content scrolling.
- [x] Compact single-row 44px headers and matching filter/sort popup position; full info tabs scroll instead of wrapping. No modification to native regions 1/2/3.
- [x] 23 frontend tests, lint/type checks/build; final browser and user review recorded separately.
- [x] Final browser at 1440×900: Details/Technicals switch with one active detail iframe; complete technical gauge/counts, 44px header, single icon rail and no horizontal page overflow. User approval remains pending.

### Regions 4/5 implementation — explicit scope, 2026-12-05

- [x] Preserve 1/2/3 renderer/native control options; only turn off native watchlist/details to replace region 4/5.
- [x] Custom main panel with existing stored watchlist above official symbol/technical summaries; existing full info component available via rail.
- [x] One integrated functional icon column; remove formerly independent action rail. Same-row Add/ellipsis, filter/sort popup, selected row, existing source-aware selection/delete and Add chooser preserved.
- [x] Pointer/keyboard panel resize with LocalStorage width, temporary Zustand panel state, collapse/switch and narrow-screen overlay. Main chart is not remounted by these device/UI operations.
- [x] 23 frontend tests, formatting/lint/type checks/build; final browser confirmed two sidebar columns/one rail, same-row Add/options, filter/info/collapse/keyboard resize, official lower widgets, centered Add dialog and narrow-screen overlay without overflow.
- [ ] User UI approval of 4/5 remains pending. Raw TV data extraction, automatic native-to-app symbol synchronization and research/live quote parity are not claimed.

### Numbered workspace / icon cleanup — latest review, 2026-12-05

- [x] Record region names 1 Top Toolbar / 2 Drawing Toolbar / 3 Chart Canvas / 4 Main Sidebar / 5 Icon Sidebar for future orders.
- [x] Remove no-function Replay/Undo/Redo/Settings/Objects/Analysis app icons and duplicate Add rail icon; keep working list/info/fullscreen/help, Add in list header/Z, Snapshot native.
- [ ] Replace native watchlist/details with the requested custom two-column 4 + 5 sidebar and consolidate retained actions into its sole icon column. Do not add another external rail or modify approved native chart controls. This is not completed by region naming.

### Confirmed search / external action restoration — 2026-12-05

- [x] Confirm native search target from screenshot: All / All sources with empty-query default results; retain native implementation rather than a research catalog substitute.
- [x] User confirmed previous action inventory and allowed controls outside TV when internal insertion is unavailable. Provide a separate 44px app action column with circular header-aligned Z; do not overlay/crop approved native controls.
- [x] Restore direct research list/Add/info/fullscreen/help actions; Object Tree/Data Window and Analysis entries truthfully show pending/unavailable. Replay/Undo/Redo/Settings placeholders keep normal hover/cursor appearance. Native Snapshot remains its camera button.
- [x] Verification: 22 frontend tests, formatting/lint/type checks/build; browser confirmed direct actions, 0px research modal center offsets, circular header Z and native/widget boundary at x=1396 in a 1440px viewport without overlap/overflow. Native All / All sources and empty-query default results work after Clear; opening search still pre-fills current symbol, so automatic empty initial query remains unresolved.
- [ ] Native watchlist add/editor/ellipsis parity remains a hosted-widget restriction; research Add is not a substitute for TV list editing. Revised app action placement awaits user UI review.

### Partial UI review and remaining edits — 2026-12-05

- [x] Record explicit approvals, requested revisions and no-comment items in `docs/UI_Layout_Review.md`; link from README and AGENTS.md. Final layout lock is not yet granted.
- [x] Add direct Z-menu entry for Add to research watchlist while preserving existing research-list/add flow. This edits the app research list, not the native TV market list.
- [ ] UI-R01–UI-R07: toolbar/rail icon restoration, native watchlist add/ellipsis expectations, circular header Z placement, default symbol-search meaning and visible research entry points require remaining review/integration decisions. Preserve approved native controls.

### Authorized native TradingView workspace — 2026-12-05

User decision: “yes, but need follow tv layout”. Supersedes the earlier fixed custom-header restriction for this approved change.

- [x] One full hosted native chart owns toolbar, Indicators, timeframe/chart-type popups, Snapshot, market watchlist/details and drawings. Remove duplicate custom header, study picker and panel rail.
- [x] Compact Z navigation remains outside chart controls in the attribution band; Data/Settings and independent research watchlist/info are accessible on demand. App dialogs retain viewport centering.
- [x] Keep PostgreSQL source-aware research list and backend data/calculation functions intact. TV quotes/list state remain separate; no invented synchronization or fallback.
- [x] Explicit native-embed limitations retained: market restrictions, responsive sidebar visibility, limited editing/favourites, no full website parity or supported drawing/layout bridge.
- Verification: 22 frontend tests, formatting/lint/type checks/build passed. Final browser confirmed native indicator search/add, grouped chart types/favourites, timeframe favourite add/remove, watchlist→EUR/USD candles/details, Z menu and centered research modal (0px offsets). Snapshot menu worked; actual download/image-cropping validation was not completed because download approval was declined. No full website-only capability is marked complete.

### Widget First integration audit — 2026-12-05

- [x] Explicit Widget First + fixed-layout rules written to AGENTS.md and README before further UI work.
- [x] Check current native components, including official Advanced Chart Web Component and live attribute updates. Record supported surfaces and missing integration interfaces in README.
- [ ] Native Indicators / timeframe / chart-type popups at existing external buttons: no documented open-dialog bridge found. Native watchlist is embedded inside the chart rather than detachable into the existing sidebar.
- [ ] User decision required before changing the fixed layout to use the native chart toolbar and embedded watchlist. No layout change or imitation native-control expansion made during this audit.
- Documentation-only audit: formatting checked; unchanged UI not reopened or repeatedly tested. This is not completion of native-control integration.

### Fixed layout / TradingView visual styling — explicit instruction, 2026-12-05

- [x] Record fixed-layout rule in AGENTS.md and README: no structural/position/dimension changes without explicit user instruction, including during bug fixes.
- [x] Apply TradingView's published system font stack and matching typography hierarchy; thin consistent icons, direct Bars/Candles/Area shortcuts, selected-grey state and dropdown. Preserve existing functionality and 48px header/sidebar geometry.
- [x] Unimplemented toolbar buttons use normal appearance with pointer/hover feedback and truthful Planned tooltips, rather than disabled/faded styling. Functional loading/validation disables remain valid.
- [x] 23 frontend tests, formatting/lint/type checks/build; final browser confirmed 48px header/rail alignment, no overflow and normal enabled pointer styling for placeholder Snapshot.
- Placeholder styling does not complete the underlying pending functions.

### Preserve approved layout — explicit correction, 2026-12-05

Supersedes the attempted native-toolbar rollback below. User explicitly requires keeping the approved layout while fixing functionality.

- [x] Restore upper-left Z, full-width app header and unchanged single sidebar/rail structure below it. Hide hosted top toolbar to avoid layout replacement.
- [x] Chart type uses documented style configuration; Indicators opens a supported study configuration picker (Moving Average/ROC/Stochastic RSI). This limited picker does not claim native full-library dialog parity. Configuration changes remount the widget and may reset drawings/settings.
- [x] Preserve watchlist + chooser fix, exact source-aware add payload, duplicate/loading/error/empty states. Remove duplicate chevron.
- [x] 23 frontend tests, lint/type checks/production build passed. Final browser confirmed upper-left Z/full-width 48px header, single sidebar/rail, line selection, MA study/value and watchlist chooser; restored Candles after testing. No new watchlist rows were written during browser validation.
- [ ] Snapshot/export remains unresolved with the external header. Do not relocate controls or change layout to work around it without user instruction.

### Chart regression correction — 2026-12-05

Supersedes the disabled custom-header iteration below.

- [x] Restore native hosted toolbar for working Indicators, candle/line/other chart types, timeframe selection and Snapshot. Remove custom disabled replacements and duplicate chevron rather than impersonating native commands.
- [x] Keep one application sidebar/rail below the native toolbar, preserving full widget sizing/attribution. Exact website header parity cannot override functioning native controls. Z navigation uses the upper-right app slot.
- [x] Watchlist + opens a source-aware stored-series chooser independently of app/widget selection. Explicit duplicates, loading/error/empty states; existing watchlist endpoint and backend preserved.
- [ ] Object Tree / crosshair Data Window and dependable drawing/layout persistence remain pending as previously recorded.

### Unified workspace correction — explicit user instruction, 2026-12-05

Supersedes the native-panel layout iteration below. The user permits placeholder buttons where existing functionality is unavailable.

- [x] One full-width header, left drawing toolbar, chart, one resizable sidebar and one right icon rail. Z menu at upper-left; sidebar/rail below header.
- [x] Use documented hide_top_toolbar / empty watchlist / details=false embed configuration to remove duplicate hosted header and panels.
- [x] Keep marked header positions. Functional app symbol/interval configuration and browser fullscreen; unsupported Chart type, Indicators, Replay, Undo/Redo, Settings and Snapshot buttons disabled/Planned. No unsupported commands or iframe manipulation.
- [x] Compact saved research watchlist with separate Last/Chg/Chg% columns, existing source-aware selection/add/delete/filter/sort and tooltips for provenance. Sidebar navigation replaces modal-based workspace panels.
- [x] Object Tree / Data Window placeholder tabs with explicit unavailable state, no fabricated chart values. Official symbol-information widgets reuse the sidebar.
- [x] Final checks: 20 frontend tests, formatting/lint/type checks/build. Desktop browser confirmed one header/rail, sidebar tabs, stored-price rows, Z menu and real AAPL 4-hour candles after interval change. Sidebar/rail y=48..900 at 1440×900, no page overflow. Narrow sidebar uses an overlay rather than compressing the chart.
- [ ] Actual Object Tree / crosshair Data Window functionality remains unsupported/pending. Placeholder controls do not satisfy functional acceptance. Drawing/layout persistence remains deferred.

### Native workspace panels — user layout refinement, 2026-12-05

- [x] Use documented hosted widget `watchlist` and `details` options for TradingView-owned market rows and in-chart symbol switching. Keep Light theme and a single responsive chart/panel container.
- [x] Remove the duplicate permanent application watchlist sidebar. Preserve the custom PostgreSQL research watchlist in an on-demand modal, including source-aware selection and add/delete.
- [x] Position application menu/action rail below the chart toolbar; retain the required attribution beneath the widget.
- [ ] Full website Object Tree / crosshair Data Window with candle/indicator values: no documented free hosted widget configuration/API. Symbol Details is not a replacement. Do not extract iframe data or substitute research candles as TV crosshair values.
- [x] Verification: 19 frontend tests, formatting/lint/type checks/build. Final browser confirmed native quote rows and EUR/USD switching/candles, saved research modal/Escape, 40px toolbar alignment and no horizontal overflow. At 622px the widget hides the native sidebar. Full website column controls are not provided (native embed shows Symbol/Last/Chg%); Malaysia remains restricted.
- Native TradingView watchlist edits/quotes do not synchronize to Zyrels PostgreSQL or notify app selection. Full website parity is not claimed; drawing/layout persistence remains separately deferred.

### Component reuse principle — explicit user instruction, 2026-12-05

**Widget First, Custom Only When Necessary.** This policy governs implementation choices within the requested phase scope and is enforced through `AGENTS.md`.

| Area | Ownership / implementation preference |
| --- | --- |
| Standard financial display and interaction | Prefer supported official TradingView widgets. Check current capabilities before building custom UI. Includes chart/drawing/indicator UI, symbol/company/fundamental display, basic technical summaries, calendar/news, market overview/quotes, heatmaps, forex tables and standard screening where suitable. |
| Existing application components | Preserve working navigation, workspace layout, custom watchlist, Data and Settings when replacement provides no meaningful benefit. |
| Quantitative research and business logic | Zyrels owns independent raw datasets, shared calculations, technical intelligence, custom research screening, strategy/backtesting, prediction/forecasting and evaluation. |

Widget displays do not replace raw-data ingestion or research calculations. Availability, licensing, data delay, supported synchronization/persistence and custom-overlay limits must be checked and documented. Use official configuration only; do not scrape widget data or call undocumented internals. New custom UI requires a concrete unmet requirement. The candidate list is not an instruction to build all widgets or advance phases.

- [x] Reuse policy recorded in repository instructions and component ownership documented.
- [x] Existing Advanced Chart options, script URL and symbol/interval mappings centralized.

### Chart implementation update — explicit user instruction, 2026-12-05

This chart-only change supersedes the previous Lightweight Charts implementation. Research ingestion/provider/calculation requirements remain unchanged.

- [x] Official TradingView Advanced Chart Widget, built-in data, Light theme, responsive container.
- [x] Native indicators, drawings, symbol search, timeframe/chart settings replace duplicate host controls and dialogs.
- [x] One-way watchlist selection via explicit TradingView symbol/interval options. Reinitialization may reset unsaved widget state.
- [x] US/MY/Forex/Gold market entry points, subject to widget availability; no change to research provider readiness.
- [x] Remove Lightweight Charts dependency and obsolete manual frontend renderer/drawing state.
- [x] Document cross-origin keyboard, layout persistence and custom-overlay limitations. Backend OHLCV/schema/providers preserved.
- [x] Final checks: 14 frontend tests, formatting/lint/type checks/build. Browser verified US/FX/Gold quotes, native chart dialogs/drawing commands, Cmd+Z and resize.
- Widget limitations observed: MYX:MAYBANK is restricted to TradingView's main site; EMA's external Pine service request failed in the test environment. Full indicator/clipboard parity is not claimed. No custom feed/overlay fallback was added.

### Pending task — reliable drawing/layout persistence

- [ ] **Deferred by user on 2026-12-05; ignore for current work.** Evaluate an officially supported chart integration that can save/load drawings and layouts, with existing Supabase PostgreSQL as the preferred long-term storage.
- Current free TradingView Widget drawings/settings may be lost on external symbol changes or page reloads. There is no supported application save/load bridge in the current implementation.
- This requirement remains pending, not completed. Do not replace the chart integration or build duplicate drawing tools for this task unless the user explicitly reactivates it. Continue other authorized work without treating it as a current blocker.

### Phase 03 — official symbol-information display slice

- [x] On-demand Symbol Info and Technical Analysis using official TradingView widgets, not custom financial/technical presentation.
- [x] Company Profile and Fundamental Data tabs for mapped stocks; excluded for Forex/Gold.
- [x] Shared Light-theme configuration, explicit app-symbol/interval mapping, embed lifecycle/retry/cleanup and attribution.
- [x] One active detail widget at a time, chart preserved while opening/switching/closing, accessible tabs and existing modal.
- [x] Document one-way synchronization, market restrictions, delivery-versus-data state and separation from independent backend research ingestion.
- [x] Final verification: 17 frontend tests, formatting/lint/type checks/build; browser confirmed four AAPL information widgets, EUR/USD info and two-tab gating, Escape, detail cleanup and main-chart iframe preservation. Broader Phase 03 gaps/MT5 deferral remain as documented.

### Phase 03 implementation progress

- [x] Stored-series selection and Lightweight Charts candlesticks/volume, with explicit provider, timeframe, price basis and last-bar date.
- [x] Display timezone formatting preserves candle timestamps and aggregation.
- [x] Initial chart view focuses on latest candles with readable bar spacing and historical pan/zoom.
- [x] Shared Python EMA/SMA, Wilder RSI/ATR and configurable MACD with closed-series validation and null warm-up.
- [x] PostgreSQL watchlist/layout and time-price drawings, revision conflict checks and session Undo/Redo.
- [x] Focused Symbol, Indicators, Layout, Drawing Manager and Chart Data modals keep permanent control rows off the chart.
- [x] Real US/Malaysia Yahoo search, persisted native/derived interval provenance and source-isolated pagination verified against PostgreSQL.
- [x] Watchlist stored close/change/change %, symbol/company filter and sorting.
- [x] Date ranges, crosshair OHLC/volume and saved log/auto price-scale settings.
- [x] Local scheduled market state with UTC as-of, holiday/DST/early-close/Bursa lunch handling; quote delay explicitly unknown.
- [x] Browser acceptance of stock history/ranges, MY timeframe switching, watchlist filtering/sorting, EMA overlays, layout scale reload, drawing edit/Undo/Redo and ruler. Tablet/mobile watchlist uses a modal.
- [ ] Sequential Forex/Gold expansion through MT5, deferred at the user's request. Phase 03 is not complete.

### Phase 01 — frozen implementation scope

以下 22 项为 Phase 01 范围，不再增加功能需求。Connection layer / Storage service 不要求未配置时具备实际连接；真实状态必须可观测。

**Project Setup**

- [x] React + Vite + TypeScript
- [x] Python + FastAPI
- [x] Tailwind CSS + shadcn/ui
- [x] npm + uv

**UI Foundation**

- [x] TradingView Supercharts Layout shell
- [x] Light Theme Design Tokens
- [x] Reusable Toolbar Components
- [x] Resizable / Collapsible Panels
- [x] Loading、Error、Empty States

**Backend Foundation**

- [x] Centralized Settings
- [x] Environment Validation without startup failure for missing external credentials
- [x] Database Connection Layer
- [x] Supabase Storage Service
- [x] Health & System Status API, including Provider Status
- [x] Provider Base Interface
- [x] Unified Error Handling

**Code Quality**

- [x] AGENTS.md
- [x] EditorConfig
- [x] ESLint + Prettier
- [x] Ruff + Pyright
- [x] Basic Unit Tests
- [x] README Startup Instructions

### Research algorithm specification gate

每个复杂研究算法实现前必须先建立 Algorithm Specification，包含 Definition、Input、Parameters、Trigger Condition、Confirmation Condition、Invalidation Condition、Output、Edge Cases、Test Cases、Algorithm Version。不得仅根据 EMA Flip、BOS、CHoCH、Divergence 等名称自行猜测业务规则。

EMA Flip 初步候选：EMA5 穿越 EMA10/20/50/100/200，支持 Bullish/Bearish、可配置严格顺序、Closed Candle 确认。状态候选为 Idle → Started → In Progress → Completed → Confirmed，以及 Failed / Expired。Maximum Duration、Failure Condition、Minimum EMA Distance 待 Phase 04 研究；这些候选不是最终算法，也不是 Phase 01 实现要求。

按对应阶段创建 `docs/research/EMA_FLIP.md`、`MARKET_STRUCTURE.md`、`DIVERGENCE.md`、`PATTERN_RECOGNITION.md`、`MARKET_REGIME.md`、`BACKTESTING_RULES.md`，不提前创建空文档。Provider 实际覆盖、价格调整能力及研究规则在对应阶段验证。

## 17. Explicit exclusions / deferred scope

| Feature | Decision |
| --- | --- |
| Authentication / User Management / Roles | Excluded |
| Supabase Auth / Realtime / Edge Functions / Cron / Queues | Excluded |
| Cloudflare R2 | Excluded initially |
| Subscription / payment | Excluded |
| Auto Trading / broker execution | Excluded |
| Pine Script clone | Excluded |
| Microservices / Kubernetes | Excluded |
| Redis / TimescaleDB | Deferred until measured need |
| Advanced deep learning / news sentiment | Deferred |
| Social trading / native mobile app | Outside initial scope |

## 18. Preparation checklist

### Supabase

- [ ] Create Supabase project.
- [ ] Obtain Project URL.
- [ ] Obtain backend Secret Key.
- [ ] Obtain PostgreSQL connection string.
- [ ] Create private bucket `zyinv-storage` or provision during implementation.

### Data providers

- [ ] Install MetaTrader 5 on Windows.
- [ ] Prepare demo broker account and server, verify Forex/XAUUSD symbols.
- [ ] Obtain Twelve Data free API key and verify entitlements.
- [ ] Obtain FRED API key.
- [ ] Prepare SEC EDGAR identifying User-Agent.
- [ ] Validate Bursa Malaysia data coverage and permitted usage.

### Development

- [ ] Prepare local project directory and Git repository.
- [ ] Add AGENTS.md and this proposal to project docs.
- [ ] Configure `.env`, `.gitignore`, `.editorconfig`.
- [ ] Fill real credentials locally; do not share or commit them.
- [ ] Confirm provider connectivity, data licensing and storage limits during integration.

## 19. Final specification and implementation status

| Item | Decision |
| --- | --- |
| Product | Zyrels Investment |
| UI | TradingView Supercharts-style workspace, Light Theme |
| Frontend | React + TypeScript + shadcn/ui + Tailwind |
| Backend | Python + FastAPI |
| Chart | TradingView Lightweight Charts |
| Database | Supabase PostgreSQL, `zyinv_` prefix |
| Storage | Supabase Storage, private `zyinv-storage` |
| Auth | None, local-first protected backend |
| Architecture | Modular Monolith |
| Markets | US Stocks, Malaysia Stocks, Forex, Gold |
| Data budget | Free-first; per-market monitoring frequency |
| Code standards | Clean, reusable, consistent, necessary line breaks, no redundant code |
| Core features | Market Monitor, Analysis, Screener, Backtesting, Prediction, Forecasting |

This document is the consolidated proposal, not evidence that production functionality has been implemented. Provider prices, quotas, coverage, data licenses, actual database schema, model performance, browser behavior and performance targets require validation. No credentials are included. The previous visual examples are represented here as text layout and functional specifications for Markdown/Codex use.


### Whole-panel switching correction — latest user instruction, 2026-12-05

- [x] Watchlist header approved by the user; preserve its layout and actions.
- [x] Region 5 list/info icons switch the entire region 4: Watchlist alone or Symbol information alone. Remove the lower summary split and obsolete compact-summary mode/styles.
- [x] Reuse existing full information tabs and official widgets. Keep only one active widget; watchlist mode mounts none. Preserve region 1/2/3, resize/collapse behaviour and research data functions.
- [x] 23 frontend tests, formatting, lint, types and production build passed. Tests cover mutual exclusion, widget switching and preservation of the main chart node.
- [ ] User review of corrected whole-panel switching; no overall UI approval claimed.


### Header spacer and nested-tab correction — latest instruction

- [x] Remove nested information tabs. Info shows official supported widgets in one scrollable panel; Watchlist remains a separate full-height mode.
- [x] Remove the 40px main-panel top offset on desktop and narrow overlays. The Watchlist header now aligns with the workspace top; preserve its approved title/Add/options design. Move its options popup anchor accordingly.
- [x] Remove the long information introduction; keep app-selection/provenance limitations in the symbol tooltip. No native chart/toolbar/drawing changes.
- [ ] User visual approval remains pending.


### Research Data Window — explicit user scope, 2026-12-05

- [x] Data Window only, no Object Tree. Existing region-5 table icon opens the new full-height region-4 panel; preserve native 1/2/3, Watchlist and Info.
- [x] Screenshot-style grouped date/time, OHLCV, bar change and volume; Python EMA 20/50/100/200 and BB 20 SMA ± 2σ. BB uses population deviation; null warm-up, observed closed bars only, no future leakage. Reuse the existing indicators API; additive output fields, no schema/provider changes.
- [x] Exact app symbol/timeframe mapping, explicit source/basis choice for ambiguous series, selectable closed candle and UTC-to-KL display. No native crosshair connection or native indicator extraction claimed.
- [x] Real loading/empty/error states, provenance and independent chart loading. Tests cover timestamp alignment, null volume/warm-up, source ambiguity, missing matches and indicator failure.
- [x] 27 frontend tests, 4 Python indicator tests, lint/types/format/build passed. Final browser confirmed real stored AAPL values, historical bar switching/latest restoration, one rail and no page overflow. Display rounding polished after visual check; no database writes.
- [ ] User visual approval remains pending.

### Phase 03 acceptance update — 2026-12-05

- [x] User approved the current workspace UI and confirmed native Snapshot export verification. See [UI Layout Review](docs/UI_Layout_Review.md).
- [ ] Drawings/layout persistence and Malaysia/Forex/Gold coverage remain on hold per user direction.
- [ ] Watchlist Add search remains plan only. The current Add dialog selects stored research series.

#### Native sidebar follow-up

- [x] Enable the official hosted Watchlist, Symbol Details and Hotlists configuration. Retain access to Zyrels research panels from the app icon sidebar.

- [x] Enable and verify native chart presets. The hosted chart loads TradingView's default EMA and preloads SPY for AAPL. The existing Compare and Indicators controls manage these overlays within the chart session.

- [x] Default the hosted chart to Bollinger Bands and Volume. The local browser confirmed both. The hosted embed has no documented per-band style defaults or exchange-only legend toggle.
- [x] Keep MACD off at startup. It remains available through the native Indicators menu.
- [x] Remove the default SPY comparison. Keep the native Compare menu available.
- [x] Embed standalone TradingView News Feed and Economic Calendar widgets in the Zyrels sidebar.
- [x] Seed the native Watchlist with the 15 requested tickers and retain AAPL and Maybank. Keep the research watchlist independent.
- [x] Use Capital.com for the native DXY row and the TradingView Events iframe embed for Economic Calendar. Verified a DXY quote and calendar event rows locally.
- [x] Replace the Z popup with direct actions and navigation on the fixed right Icon Sidebar.
- [x] Consolidate the duplicate Data connections and Workspace settings routes. Settings retains connection checks, sync/import operations and display information. The old /data route redirects to Settings.
- [x] Open Workspace settings as a dialog over the mounted Supercharts workspace. Preserve legacy Settings and Data links through redirects.
- [x] Present Workspace settings connection status and configuration in simple tables.
- [x] Open Symbol information, News Feed and Economic Calendar as right-side drawers at 40% viewport width.
- [x] Use the 40% drawer for Watchlist and Research Data Window. Use the selected watchlist series as the exact source for candles and indicators.
- [x] Mirror the seeded native TradingView instrument roster in the Zyrels Watchlist drawer while retaining stored-series selection and price provenance.
- [x] Synchronize mapped saved Watchlist symbols from Zyrels to the TradingView embed. The hosted Widget does not provide a reverse Watchlist event API.
- [x] Dismiss right-side drawers on outside click or Watchlist symbol selection.
- [x] Persist the current 17-symbol roster in PostgreSQL and read it into both Watchlists independently of OHLCV ingestion.
- [x] Save the app's startup timeframe and indicator defaults in LocalStorage. Apply the saved preferences on chart workspace startup.

### Phase 04 — Technical Intelligence progress

- [x] Specify and implement [EMA Intelligence v1.0](docs/research/EMA_INTELLIGENCE.md) on observed closed bars using shared Python EMA values. Surface alignment, pairwise crosses, spread, distance and slope through the existing indicators API and Research Data Window.
- [x] Implement the versioned EMA Flip lifecycle, compression/expansion, exhaustion, and higher-timeframe alignment. Report historical outcomes against explicit horizon and target parameters.
- [x] Implement versioned market structure, pattern/divergence detection and independent market-regime axes. Market-specific and cross-provider calibration remains dependent on data coverage.
- [x] Render the EMA Intelligence series and crossing markers in a separate Lightweight Charts view inside Research Data Window. The hosted Supercharts widget does not expose an API for plotting Zyrels research series.
- [x] Add a dedicated Analysis page with the existing stored-series EMA chart and candle details. Use an exact stored series from the series selector.
- [x] Lay out Analysis as a chart beside its Data Window, with a stored-series, timeframe and indicator toolbar and the shared workspace icon rail.
- [x] Refine the Analysis toolbar with searchable series and indicator dialogs, Candlesticks and Close Line controls, and a matched-height Data Window layout.
- [x] Specify and implement [Market Structure v1.0](docs/research/MARKET_STRUCTURE.md) for confirmed HH/HL/LH/LL swings from stored closed candles, with optional chart labels and pivot details.

- Analysis defaults to one marker per candle and the current support/resistance levels. Data Window starts with the overlay controls, including one collapsible EMA group with a master visibility checkbox and six length checkboxes. EMA uses the symbol and timeframe selected in the Analysis toolbar. Data Window sections expand and collapse independently.
- Formula review revised false-breakout tracking (Structure v1.2), regime labels (v1.1), and exact Flip outcome boundaries (v1.1). Analysis reads the API outcome statistics directly.
- [x] Phase 04.1 bounded refinement: classify EMA Flip outcome availability (v1.2), add normalized EMA slope and signed pair distance (v1.1), and report independent trend strength and unavailable volatility (regime v1.2). Keep the conservative higher-timeframe cutoff.
- [ ] Phase 04.1 follow-up: advanced Flip excursions/time-to-target, alternative compression/expansion rules, and faster higher-timeframe availability when reliable metadata exists.
- Phase 04 specifications: [EMA Flip](docs/research/EMA_FLIP.md), [Market Structure](docs/research/MARKET_STRUCTURE.md), [Patterns](docs/research/PATTERN_RECOGNITION.md), [Divergence](docs/research/DIVERGENCE.md) and [Market Regime](docs/research/MARKET_REGIME.md). The local Analysis page exposes these on existing stored OHLCV. No ingestion or schema change is required.

### Phase 05 — Strategy & Backtesting progress

- [x] Specify the first strategy and simulation rules in [Backtesting Rules v1.0](docs/research/BACKTESTING_RULES.md), sharing the existing EMA, ATR, EMA Flip and confirmed structure calculations.
- [x] Add Strategy Lab controls for entry/exit, stop/target, sizing, capital, costs and chronological validation. Save immutable strategy snapshots in the local browser archive.
- [x] Simulate exact stored closed series, record version and data fingerprint, and expose trades, equity/drawdown, required metrics, comparison and export.
- [x] Verify deterministic results, next-open fills, conservative stop ordering and gap handling, costs, chronological segment isolation and real stored AAPL browser output.
- The v1.0 baseline uses the shared Python simulator for explicit bar ordering. Strategy versions and runs are local browser records. VectorBT parameter sweeps and automated fitting are deferred.

- Phase 05 UI refinement: compact settings beside results, contextual cost/validation explanations, four headline metrics and expandable detail tables, with a stacked narrow-screen layout.

- Phase 05 usage guide: header button opens a centered dialog with usage steps, rule definitions, grouped expandable formulas and examples, result interpretation and browser archive details.

- Phase 05 guide refinement: complete English/Chinese instructions and formula examples, with left-aligned rule descriptions.

- Phase 05 controls: padded Run backtest button, icon-only Analysis navigation, and right-sidebar question-mark button for the bilingual guide.

- User UI revision: remove the TradingView chart help modal and its Chart help icon from the workspace.

- Sidebar visibility revision: keep functional right-rail actions visible on all pages and provide shared research drawers on Backtesting.

### Phase 06 — Fundamental & Macro progress

- [x] Versioned financial/macro definitions, SEC company-facts adapter, explicit FRED vintage requests and financial ratios.
- [x] Immutable PostgreSQL snapshots, idempotent saves, source URLs, report periods, publication dates, revisions and currency.
- [x] Bilingual research page, snapshot selection, as-of filtering, JSON import/export and permanent sidebar entry.
- [x] Validated import support for Malaysia statements, BNM/PMI observations and corporate/central-bank events.
- [ ] Automatic Malaysia/BNM ingestion and broader US statement taxonomy coverage.
- [ ] Final browser acceptance of the explicit Apply-date control.

### Phase 07 — Market Screener progress

- [x] Screen synced series only, one provider and price basis per row, using shared `calculate` and EMA Intelligence results.
- [x] Filters for market, timeframe, trend, EMA status, RSI, price, volume and ATR percent. Results show scope, UTC bar time in Asia/Kuala_Lumpur, missing inputs, search and sort.
- [x] Annual fundamental filters reuse `financial_analysis` v1.0 when a snapshot subject equals the symbol. Null ratios stay N/A.
- [x] Symbol opens a mapped TradingView chart; every row opens its stored Analysis series.
- [x] Saved screens in PostgreSQL (`0008_saved_screens`). Draft filters stay in Zustand.
- [x] Empty, configuration and error states. Startup does not require credentials.
- [ ] EMA Flip, BOS and CHoCH predicates. No screener threshold is specified.
- [ ] SEC CIK-to-ticker mapping, macro-to-symbol joins, prediction probability, DCF and peer comparison.
- [ ] Live browser pass against a populated synced pool in this environment.

### Phase 08 — Prediction progress

- [x] Historical-frequency baseline v1.0 for price direction and EMA Flip success. Frequencies are stored separately from probability, which stays null. See [Prediction baseline v1.0](docs/research/PREDICTION_BASELINE.md).
- [x] Price direction uses the sign of the close exactly N bars later. Neutral is exact equality. A nonpositive close is unavailable. N is required because no default is specified.
- [x] EMA Flip success reuses `calculate_flip` v1.2. The specified defaults are 10 bars and 2%. The run records the submitted values.
- [x] Expanding walk-forward folds. A fold freezes class counts from labels whose horizon bar is already stored at the first test decision. Test blocks do not overlap and are not shuffled.
- [x] Outcome tracking writes the actual class when that horizon bar is stored, without refitting the saved frequency.
- [x] PostgreSQL `zyinv_prediction_runs`, `zyinv_predictions` and `zyinv_prediction_outcomes` in migration `0009_predictions`.
- [x] Prediction page with empty, configuration and error states. Times display in Asia/Kuala_Lumpur.
- [ ] Calibrated probabilities. No calibration method is specified.
- [ ] Trend continuation, trend reversal, breakout, S/R break, target hit and volatility change. No label rules are specified.
- [ ] Scikit-learn comparison baseline. Not added in this version.
- [ ] Research defaults for the price-direction horizon, minimum training labels and test-window length. These need CHIN PING's decision.
- [ ] Live browser pass against a populated synced series in this environment.
