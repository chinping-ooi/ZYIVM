# RSI and MACD Divergence v1.0

Use consecutive confirmed same-side price pivots from one closed series. Sample RSI and MACD line at the pivot bars, with the shared indicator parameters. Bearish means a higher price high and a strictly lower oscillator. Bullish means a lower price low and strictly higher oscillator. Ties and missing/warm-up values do not qualify. Confirmation is the second swing's confirmation bar; emit indicator and direction once on that bar. Never backfill the pivot mark in the signal timeline.
