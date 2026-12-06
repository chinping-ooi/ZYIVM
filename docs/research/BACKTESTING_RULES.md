# Strategy and Backtesting v1.0

## Input and versions

Simulate one long-only, cash-funded position at a time on one exact stored instrument, provider, timeframe and price basis. Use sorted closed candles with positive OHLC and no synthetic bars. Load preceding history for indicator warm-up, up to the existing 10,000-bar limit. A date range means inclusive UTC opening dates. Require at least two closed bars in the range and sufficient indicator warm-up for the configured rules. Record the complete request, algorithm version and SHA-256 of the actual ordered input candles including warm-up. A changed snapshot produces a different fingerprint. Share the existing EMA, ATR, EMA Intelligence/Flip and confirmed structure calculations.

## Rules and triggers

Select EMA cross, six-EMA alignment transition or confirmed EMA Flip independently for entry and exit. Exit also supports risk controls only. The EMA cross uses configurable fast/slow lengths and the shared SMA-seeded EMA. Enter bullish and exit bearish. Signals use closed bars and apply at the next observed bar's open. Pending entries at the final close cannot execute. Exits take precedence and an exit does not re-enter on the same bar. Stop and target orders can first execute on the entry bar, after the open fill.

Stop choices are fixed percentage from actual entry fill, ATR multiple using the signal bar's ATR, or the signal bar's available confirmed support. Require positive risk and a stop below the entry execution reference price. Skip entries with missing or invalid stop or required target data. Take profit choices are fixed percentage, reward-to-risk multiple or dynamic confirmed resistance. The dynamic target starts at the signal bar's available resistance, then can update at subsequent closes to newly available resistance strictly above that close, effective starting with the next bar. Target must start above the actual entry fill. A closing order is processed at the last bar's close to settle the simulation.

## Execution, size and costs

For an existing position, a stop gap executes at the adverse open and a target gap uses the target price. Then process a queued signal exit at the open. For positions still open, evaluate stop and target against the bar's low and high. When both touch, use the stop. All buys multiply the execution reference by `1 + (half spread + slippage) / 10,000`, and sells by `1 − (half spread + slippage) / 10,000`. Commission in basis points applies to executed notional on both sides. Size uses either a percent of available cash or a percent of pre-entry equity divided by all-in initial risk per unit. Cap both by available cash including entry commission. Fractional quantities represent research units. No leverage, borrowing, dividends, tax or live fills.

## Outputs and validation

Return price bars, trades including signal and fill timestamps, cost totals, liquidation-value equity and drawdown. Equity marks use each close with estimated exit costs. Drawdown measures percentage from the running peak including starting capital. Report net profit, return, win rate, profit factor, maximum drawdown, realized risk/reward (average winning trade / average absolute losing trade), expectancy, Sharpe, Sortino, total trades, maximum consecutive losses and average holding bars including entry and exit. Ratios with zero denominators are null. Sharpe uses population standard deviation of per-observed-bar equity returns and zero risk-free rate. Sortino uses root mean square of negative returns with nonnegative bars contributing zero. Annualize D/W/M with factors 252/52/12 under an explicit convention. Other intervals report per-observed-bar ratios with factor 1.

Optional chronological holdout splits by observed bar index, runs an independent cash baseline for each segment and uses earlier bars only for warm-up. Optional rolling evaluations divide the holdout into consecutive nonoverlapping folds with independent capital and earlier-only warm-up. Strategy parameters stay fixed throughout. These are comparisons for a preselected configuration; no optimization is performed. Strategy edits can be saved as immutable browser-local versions and results can be compared, archived locally and exported with their provenance.

## Acceptance tests

Verify prefix-stable signals, next-open execution, warm-up/open-tail filtering, conservative ambiguous candles and gaps, fees and position sizing, metrics and reproducibility, chronological boundaries, exact series selection, and informative insufficient-data errors.
