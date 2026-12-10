# Prediction baseline v1.0

Research output only. A stored frequency is not a probability and is not an order.

## Price direction

The horizon `h` is a required whole number of observed closed bars. No default horizon is written for this target.

On decision bar `t`, after that bar has closed:

- unavailable when `close[t]` or `close[t+h]` is nonpositive
- pending when bar `t+h` is not stored
- up when `close[t+h] > close[t]`
- down when `close[t+h] < close[t]`
- neutral only when the two closes are equal after the indicator engine's float conversion

No percent band is applied. Equality is exact.

## EMA Flip success

Reuse EMA Flip v1.2. A sample exists only at a confirmed bar. The outcome boolean is the shared engine's outcome, not a second calculation. Success and failure are the evaluated classes. A nonpositive confirmation close is unavailable immediately. A missing horizon bar is pending. An empty outcome list on a matured horizon bar is unavailable.

The flip specification's defaults are `h = 10` and a 2% directional target. The run records the values that were submitted. Other flip settings start from that specification: 30 bars, strict order off, minimum separation 0.

## Historical frequency

Model version `historical-frequency-1.0`.

For a decision at bar `t`, training labels are earlier decisions whose horizon bar index is `<= t`. The decision's own label is excluded. The predicted class is the unique most frequent training class. An equal top count is a tie: no class is chosen.

The class shares are stored as `historical_frequency`. `probability` stays null and `probability_status` is `not_calibrated`. No calibration method is specified.

## Walk-forward

`min_train_labels` and `test_bars` are required. No research default is specified.

Eligible labeled decisions are those with enough knowable labels. They are taken in time order and split into consecutive blocks of `test_bars`. The last block may be shorter; that fold is marked insufficient. Each block freezes the counts knowable at its first decision. Blocks do not overlap and are not shuffled. Adding later bars does not change an earlier block's frozen counts.

A still-pending decision can be stored when it already has enough knowable labels. Its frequency uses only labels whose horizon bar is stored at or before that decision. Saving the outcome later does not change the stored frequency.

Reported fold metrics are accuracy among decisions that chose a class, multiclass Brier score of the frequency vector, and precision/recall. Ties are not counted as correct. Sample counts are always shown. No minimum reliable sample size is specified.

## Not in this version

Trend continuation, trend reversal, breakout, support/resistance break, target hit, and volatility change have no label rule. A scikit-learn baseline is named for a later comparison and is not fitted here.
