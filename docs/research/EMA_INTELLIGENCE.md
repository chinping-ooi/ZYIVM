# EMA Intelligence v1.0

## Definition and input

Describe EMA alignment and record pairwise EMA5 crosses on a single stored series. Use observed closed candles ordered by UTC opening time from one instrument, provider, timeframe and price basis. Reuse the shared close-based, SMA-seeded EMA. Do not insert missing bars.

## Parameters

Use periods 5, 10, 20, 50, 100 and 200. Calculate slopes over one observed bar. Normalize EMA spread and close-to-EMA20 distance as percentages.

## Trigger, confirmation and invalidation

- Alignment is bullish when all six EMAs are strictly descending in order of period. It is bearish when they are strictly ascending. Other fully warmed arrangements, including ties, are mixed.
- For each of EMA10/20/50/100/200, record an upward cross when the previous EMA5 was at or below the target and the current EMA5 is above it. Record a downward cross using the reverse inequalities.
- A cross is confirmed on the close of the current bar. Return simultaneous crosses in ascending target-period order. Touching without moving to the other side produces no event on that bar.
- Alignment is recalculated on each closed bar. A confirmed cross is a historical observation and is never invalidated or backdated. This version has no multi-bar trade or flip state.

## Output and edge cases

Each result attaches to the candle's UTC opening time in the indicators API. Include the algorithm version, alignment, target periods crossed above and below, EMA slopes in price units per observed bar, EMA spread and close-to-EMA20 distance. Spread is `100 × (max EMA − min EMA) / close`. Distance is `100 × (close − EMA20) / EMA20`. Return null for a metric when its inputs are warming up or its denominator is nonpositive. An empty crossover list means no event was confirmed. A pair needs two consecutive available EMA observations before a cross is evaluated.

## Test cases

- Rising, falling and flat closes produce bullish, bearish and mixed alignment once EMA200 has warmed.
- A move above or below after equality records the appropriate cross. Simultaneous crosses retain target order.
- Missing warm-up values produce null metrics and no false first-observation crossover.
- Appending later candles leaves prior results unchanged.

EMA Flip lifecycle, compression and expansion thresholds, exhaustion, multi-timeframe alignment, outcome rates, market structure, patterns and regimes require their own specifications.

## v1.1 — normalized slope and selected-pair distance

Keep the v1.0 metrics. Add one signed percentage slope per EMA: `100 × (EMA[t] − EMA[t−L]) / EMA[t−L]`, where L defaults to five observed closed bars and is configurable from 1 to 500. Report null until both values exist and the reference EMA is positive.

For two distinct selected EMA periods from the supported six, return their signed price distance `EMA[first] − EMA[second]` and that distance as a percentage of the current close. The default pair is 5 and 20. Return null until both EMAs exist, and return null for the percentage when the close is nonpositive. Reversing the pair reverses the sign. Echo the selected pair and slope lookback.
