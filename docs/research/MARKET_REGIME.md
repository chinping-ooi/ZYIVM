# Market Regime v1.1

Use closed bars and shared EMA/ATR plus confirmed structure. Full bullish/bearish EMA alignment gives the trend axis; mixed is labeled mixed alignment because the EMA ordering alone does not establish a range. Warm-up is unknown. Volatility axis uses ATR divided by positive close and compares it to the median of the previous 20 available observed values. High is at least 1.5× and low at most 0.67× median. After warm-up, positive values strictly between the two thresholds are labeled normal volatility. Equal zero volatility is low; a positive value over zero median is high. Warming up yields no volatility label. Independently report EMA compression, confirmed structural breakout, potential reversal on CHoCH and exhaustion from EMA Flip rules. Recalculate each bar; labels can coexist and are observations rather than outcome predictions. Tests cover warm-up and simultaneous labels.

## v1.2 — independent strength and unavailable volatility

Keep direction labels based on EMA alignment. Add a separate strength axis using the absolute normalized EMA20 slope over the configured EMA lookback (default five observed bars). Weak is below 0.5%, moderate is at least 0.5% and below 1%, and strong is at least 1%. Classify unavailable if the slope is unavailable. Strength describes EMA20 movement over the selected number of bars and does not assign a direction or confidence score. These thresholds are research defaults and results depend on the bar timeframe and lookback.

Volatility is unavailable if ATR or a positive close is missing, the 20-value baseline is not ready, or the baseline median is zero. Keep the existing thresholds against positive baselines and continue excluding the current observation from its own baseline.
