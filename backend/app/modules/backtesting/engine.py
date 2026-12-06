"""Closed-bar cash simulation, specified in docs/research/BACKTESTING_RULES.md."""

from dataclasses import asdict, dataclass
from hashlib import sha256
from math import isfinite, sqrt
from statistics import fmean, pstdev
from typing import Literal

from app.engine.ema_flip import FlipRules, calculate_flip
from app.engine.ema_intelligence import calculate_ema_intelligence
from app.engine.indicators import calculate, ema
from app.engine.market_structure import calculate_market_structure
from app.engine.structure_analysis import analyze_structure
from app.modules.backtesting.schemas import BacktestRequest
from app.providers.base import Candle, Timeframe

VERSION = "1.0"
Reason = Literal["stop", "target", "signal", "end_of_range"]


@dataclass(frozen=True)
class Bar:
    time: str
    open: float
    high: float
    low: float
    close: float


@dataclass
class Position:
    signal_index: int
    index: int
    quantity: float
    fill: float
    reference: float
    fee: float
    stop: float
    target: float | None

    @property
    def cost(self) -> float:
        return self.fill * self.quantity + self.fee


@dataclass(frozen=True)
class Trade:
    signal_time: str
    entry_time: str
    exit_signal_time: str | None
    exit_time: str
    quantity: float
    entry_price: float
    exit_price: float
    commission: float
    spread_slippage: float
    pnl: float
    return_percent: float
    holding_bars: int
    reason: Reason


@dataclass(frozen=True)
class Signal:
    enter: bool
    exit: bool
    atr: float | None
    support: float | None
    resistance: float | None


def _signals(
    candles: list[Candle], config: BacktestRequest
) -> tuple[list[Signal], int]:
    rules = config.strategy
    values = calculate(candles, rules.atr_period)
    closes = [float(bar.close) for bar in candles]
    modes = {rules.entry, rules.exit}
    warmup = 0
    ups: list[set[str]] = [set() for _ in candles]
    downs: list[set[str]] = [set() for _ in candles]
    if "ema_cross" in modes:
        fast, slow = ema(closes, rules.fast), ema(closes, rules.slow)
        warmup = rules.slow
        for i in range(rules.slow, len(candles)):
            a, b, prior_a, prior_b = fast[i], slow[i], fast[i - 1], slow[i - 1]
            assert a is not None and b is not None
            assert prior_a is not None and prior_b is not None
            if prior_a <= prior_b and a > b:
                ups[i].add("ema_cross")
            elif prior_a >= prior_b and a < b:
                downs[i].add("ema_cross")
    if modes.intersection({"ema_alignment", "ema_flip"}):
        warmup = max(warmup, 200)
        intelligence = calculate_ema_intelligence(closes, values)
        for i in range(200, len(candles)):
            now, before = intelligence[i]["alignment"], intelligence[i - 1]["alignment"]
            if now != before:
                if now == "bullish":
                    ups[i].add("ema_alignment")
                if now == "bearish":
                    downs[i].add("ema_alignment")
        if "ema_flip" in modes:
            for i, point in enumerate(
                calculate_flip(closes, intelligence, values, FlipRules())
            ):
                if point["state"] == "confirmed":
                    (ups if point["direction"] == "up" else downs)[i].add("ema_flip")
    if rules.stop == "atr":
        warmup = max(warmup, rules.atr_period - 1)
    levels = (
        analyze_structure(candles, calculate_market_structure(candles))[0]
        if rules.stop == "structure" or rules.target == "dynamic"
        else None
    )
    return [
        Signal(
            i >= warmup and rules.entry in ups[i],
            i >= warmup and rules.exit in downs[i],
            atr,
            levels[i]["support"] if levels else None,
            levels[i]["resistance"] if levels else None,
        )
        for i, atr in enumerate(values["atr"])
    ], warmup


def _open(
    bars: list[Bar],
    i: int,
    signal: Signal,
    cash: float,
    config: BacktestRequest,
    friction: float,
    commission: float,
) -> Position | None:
    rules = config.strategy
    reference = bars[i].open
    fill = reference * (1 + friction)
    match rules.stop:
        case "fixed":
            stop = fill * (1 - rules.stop_percent / 100)
        case "atr":
            stop = (
                fill - rules.atr_multiple * signal.atr
                if signal.atr is not None
                else None
            )
        case "structure":
            stop = signal.support
    if stop is None or not 0 < stop < reference:
        return None
    match rules.target:
        case "fixed":
            target = fill * (1 + rules.target_percent / 100)
        case "reward_risk":
            target = fill + (fill - stop) * rules.reward_risk
        case "dynamic":
            target = signal.resistance
            if target is None or target <= fill:
                return None
        case "none":
            target = None
    unit_cost = fill * (1 + commission)
    affordable = cash / unit_cost
    if rules.sizing == "risk":
        unit_risk = unit_cost - stop * (1 - friction) * (1 - commission)
        quantity = min(affordable, cash * rules.risk_percent / (100 * unit_risk))
    else:
        quantity = affordable * rules.allocation_percent / 100
    return Position(
        i - 1, i, quantity, fill, reference, fill * quantity * commission, stop, target
    )


def _exit_reference(
    position: Position, bar: Bar, signal_exit: bool, carried: bool, last: bool
) -> tuple[Reason, float] | None:
    target = position.target
    if carried:
        if bar.open <= position.stop:
            return "stop", bar.open
        if target is not None and bar.open >= target:
            return "target", target
        if signal_exit:
            return "signal", bar.open
    if bar.low <= position.stop:
        return "stop", position.stop
    if target is not None and bar.high >= target:
        return "target", target
    if last:
        return "end_of_range", bar.close
    return None


def _trade(
    bars: list[Bar],
    i: int,
    position: Position,
    reason: Reason,
    reference: float,
    friction: float,
    commission: float,
) -> tuple[Trade, float]:
    fill = reference * (1 - friction)
    notional = fill * position.quantity
    fee = notional * commission
    proceeds = notional - fee
    pnl = proceeds - position.cost
    return Trade(
        bars[position.signal_index].time,
        bars[position.index].time,
        bars[i - 1].time if reason == "signal" else None,
        bars[i].time,
        position.quantity,
        position.fill,
        fill,
        fee + position.fee,
        (position.fill - position.reference + reference - fill) * position.quantity,
        pnl,
        pnl / position.cost * 100,
        i - position.index + 1,
        reason,
    ), proceeds


def _metrics(
    capital: float,
    equity: list[float],
    drawdown: list[float],
    trades: list[Trade],
    timeframe: Timeframe,
) -> dict[str, float | int | None]:
    wins = [trade.pnl for trade in trades if trade.pnl > 0]
    losses = [-trade.pnl for trade in trades if trade.pnl < 0]
    running_losses = maximum_losses = 0
    for trade in trades:
        running_losses = running_losses + 1 if trade.pnl < 0 else 0
        maximum_losses = max(maximum_losses, running_losses)
    returns = [
        now / previous - 1
        for previous, now in zip([capital, *equity[:-1]], equity, strict=True)
        if previous > 0
    ]
    mean = fmean(returns) if returns else 0
    deviation = pstdev(returns) if returns else 0
    downside = sqrt(fmean(min(0, value) ** 2 for value in returns)) if returns else 0
    periods = {Timeframe.D1: 252, Timeframe.W1: 52, Timeframe.MN1: 12}.get(timeframe, 1)
    total = len(trades)
    profit = equity[-1] - capital
    return {
        "net_profit": profit,
        "total_return_percent": profit / capital * 100,
        "win_rate_percent": len(wins) / total * 100 if total else None,
        "profit_factor": sum(wins) / sum(losses) if losses else None,
        "max_drawdown_percent": max(drawdown),
        "realized_risk_reward": fmean(wins) / fmean(losses)
        if wins and losses
        else None,
        "expectancy": fmean(trade.pnl for trade in trades) if total else None,
        "sharpe": mean / deviation * sqrt(periods) if deviation else None,
        "sortino": mean / downside * sqrt(periods) if downside else None,
        "periods_per_year": periods,
        "total_trades": total,
        "maximum_consecutive_losses": maximum_losses,
        "average_holding_bars": fmean(trade.holding_bars for trade in trades)
        if total
        else None,
        "total_commission": sum(trade.commission for trade in trades),
        "total_spread_slippage": sum(trade.spread_slippage for trade in trades),
    }


def _simulate(
    bars: list[Bar],
    signals: list[Signal],
    start: int,
    end: int,
    config: BacktestRequest,
) -> tuple[dict[str, float | int | None], list[Trade], list[dict[str, float | str]]]:
    cash = peak = config.capital
    friction = (config.spread_bps / 2 + config.slippage_bps) / 10000
    commission = config.commission_bps / 10000
    position = None
    trades = []
    equity = []
    drawdown = []
    curve = []
    for i in range(start, end):
        bar, current = bars[i], signals[i]
        prior = signals[i - 1] if i > start else None
        carried = position is not None
        if not carried and prior and prior.enter and not prior.exit and cash > 0:
            position = _open(bars, i, prior, cash, config, friction, commission)
            if position:
                cash -= position.cost
        if position:
            execution = _exit_reference(
                position, bar, bool(prior and prior.exit), carried, i == end - 1
            )
            if execution:
                trade, proceeds = _trade(
                    bars, i, position, *execution, friction, commission
                )
                trades.append(trade)
                cash += proceeds
                position = None
            elif (
                config.strategy.target == "dynamic"
                and current.resistance is not None
                and current.resistance > bar.close
            ):
                position.target = current.resistance
        value = cash
        if position:
            value += bar.close * (1 - friction) * (1 - commission) * position.quantity
        if not isfinite(value):
            raise ValueError("Portfolio value exceeds the supported numeric range.")
        peak = max(peak, value)
        decline = (peak - value) / peak * 100
        equity.append(value)
        drawdown.append(decline)
        curve.append({"time": bar.time, "equity": value, "drawdown_percent": decline})
    return (
        _metrics(config.capital, equity, drawdown, trades, config.timeframe),
        trades,
        curve,
    )


def run_backtest(candles: list[Candle], config: BacktestRequest) -> dict[str, object]:
    bars = [
        Bar(
            candle.open_time.isoformat(),
            *(
                float(value)
                for value in (
                    candle.open,
                    candle.high,
                    candle.low,
                    candle.close,
                )
            ),
        )
        for candle in candles
    ]
    if any(
        not (1e-9 <= value <= 1e12 and isfinite(value))
        for bar in bars
        for value in (bar.open, bar.high, bar.low, bar.close)
    ):
        raise ValueError(
            "Backtests require positive OHLC values within the supported numeric range."
        )
    start = next(
        (
            i
            for i, candle in enumerate(candles)
            if candle.open_time.date() >= config.start
        ),
        len(bars),
    )
    end = len(bars)
    if end - start < 2:
        raise ValueError(
            "Select a date range containing at least two stored closed candles."
        )
    signals, warmup = _signals(candles, config)
    if end - 2 < warmup:
        raise ValueError(
            "Insufficient closed candle history for the selected strategy warm-up."
        )
    validation = []
    if config.holdout_percent:
        count = end - start
        holdout = count * config.holdout_percent // 100
        split = end - holdout
        if split - start < 2 or holdout < 2 * config.validation_folds:
            raise ValueError(
                "The date range is too short for the requested holdout folds."
            )
        segments = [("In-sample", start, split)]
        segments.extend(
            (
                f"Holdout {i + 1}",
                split + holdout * i // config.validation_folds,
                split + holdout * (i + 1) // config.validation_folds,
            )
            for i in range(config.validation_folds)
        )
        for name, left, right in segments:
            if right - 2 < warmup:
                raise ValueError(
                    "A validation segment has insufficient strategy warm-up."
                )
            metrics, _, _ = _simulate(bars, signals, left, right, config)
            validation.append(
                {
                    "name": name,
                    "start": bars[left].time,
                    "end": bars[right - 1].time,
                    "metrics": metrics,
                }
            )
    metrics, trades, curve = _simulate(bars, signals, start, end, config)
    digest = sha256()
    for candle in candles:
        digest.update(candle.model_dump_json().encode())
        digest.update(b"\n")
    return {
        "strategy_version": VERSION,
        "data_fingerprint": digest.hexdigest(),
        "input_bars": len(bars),
        "warmup_bars": start,
        "parameters": config.model_dump(mode="json"),
        "metrics": metrics,
        "trades": [asdict(trade) for trade in trades],
        "curve": curve,
        "bars": [asdict(bar) for bar in bars[start:end]],
        "validation": validation,
    }
