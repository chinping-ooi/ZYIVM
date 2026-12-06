# Market Structure v1.0

## Definition and input

Identify confirmed swing highs and lows on one ordered, closed, stored OHLCV series. Each series has one instrument, provider, timeframe and price basis. Compare native decimal OHLC prices. Advance by observed closed bars and do not fill gaps.

## Parameters

Use two observed bars on each side of a candidate pivot. This fixed width is a v1.0 design choice.

## Trigger, confirmation and invalidation

- A swing high has a strictly higher High than each of the two bars before it and the two bars after it. A swing low has a strictly lower Low than all four neighbors.
- A pivot becomes available only at the close of the second following observed bar. Emit the event on that confirmation bar. The API identifies bars by open time. The confirmation bar's open time is an identifier and never an earliest actionable timestamp.
- Compare highs only to the previously confirmed swing high. Emit HH when higher and LH when lower. Compare lows only to the previously confirmed swing low. Emit HL when higher and LL when lower. First swings and swings equal to the previous same-kind swing are labeled H or L.
- A candidate fails if any required neighbor matches or exceeds its High for a swing high, or matches or undercuts its Low for a swing low. A confirmed event remains part of the historical series.

## Output and edge cases

The indicators API returns the algorithm version and an event array for each closed bar. An event contains the swing side, classification, pivot price as a decimal string and the pivot bar's UTC open time. The enclosing point identifies the confirmation bar. An outside candle can yield both events in high-then-low order. The first four bars cannot confirm a pivot. The last two bars can confirm earlier pivots and cannot themselves be confirmed by data beyond the supplied range.

Analysis plots optional labels on confirmation bars. Data Window reports the corresponding pivot date and price. The labels describe structure events and carry no trading recommendation.

## Tests

Verify first and successive swing labels, no output before confirmation, ties, sparse sessions, outside bars, rejection of open or mixed series and unchanged historical results when later bars are appended.

BOS, CHoCH, support/resistance and other structure rules require separate specifications.

## Structure extension v1.1

Use only levels previously confirmed as of the start of the bar. The last confirmed high and low are resistance and support. Project each trendline using the last two same-side pivots and their observed bar indices, beginning only after both were confirmed. A close strictly beyond an unbroken level triggers a breakout and sets direction. Call the structural break BOS if direction is new or continues and CHoCH if it reverses. Each level can break once. A wick past a level with the close returning to or within it is a liquidity sweep. A close back through a previously broken level within three observed bars flags a false breakout on that later bar. No retroactive event edits. Report independent highs and lows if both sides are swept. Compare explicitly selected higher timeframe alignment using the most recent higher bar whose successor has already opened by the base bar's open. This conservative rule avoids early use of higher bars and can postpone availability across holidays or gaps. Test prefix stability, level replacement, one-shot breaks and higher bar cutoff.

## Structure extension v1.2

Track each broken pivot independently for the following three closed bars. A newer break on the same side does not discard an earlier break's reclaim window. Emit the side's false-breakout event once per bar if one or more tracked levels are reclaimed, then retire each reclaimed level.
