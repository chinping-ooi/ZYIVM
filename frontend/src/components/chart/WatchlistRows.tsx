import { useState } from 'react';
import type { WatchItem } from '../../services/monitor';

type WatchlistRow =
  | { symbol: string; name: string; item: WatchItem; chartSymbol?: never }
  | { symbol: string; name: string; item?: never; chartSymbol: string };

export function WatchlistRows({
  items,
  onSelect,
  onRemove,
  busy,
  controlsId,
  selectedId,
  chart,
}: {
  items: WatchItem[];
  onSelect: (item: WatchItem) => void;
  onRemove: (id: number) => void;
  busy: boolean;
  controlsId?: string;
  selectedId?: number;
  chart?: {
    selectedSymbol: string;
    symbols: readonly string[];
    symbolFor: (item: WatchItem) => string | null;
    onSelect: (symbol: string) => void;
  };
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('saved');
  const saved = items.map((item) => ({ symbol: item.symbol, name: item.name, item }));
  const ordered: WatchlistRow[] = [];
  if (chart) {
    const matches = new Map<string, typeof saved>();
    for (const row of saved) {
      const symbol = chart.symbolFor(row.item);
      if (!symbol) continue;
      const existing = matches.get(symbol) ?? [];
      existing.push(row);
      matches.set(symbol, existing);
    }
    for (const chartSymbol of chart.symbols) {
      const matched = matches.get(chartSymbol);
      if (matched) ordered.push(...matched);
      else ordered.push({ symbol: chartSymbol.split(':')[1], name: chartSymbol, chartSymbol });
    }
  }
  const included = new Set(ordered.map((row) => row.item?.id));
  ordered.push(...saved.filter(({ item }) => !included.has(item.id)));

  const rows = ordered.filter(({ symbol, name }) =>
    `${symbol} ${name}`.toLowerCase().includes(search.toLowerCase()),
  );
  if (sort === 'symbol') rows.sort((a, b) => a.symbol.localeCompare(b.symbol));
  if (sort === 'change')
    rows.sort((a, b) => {
      if (a.item?.change_percent == null) return b.item?.change_percent == null ? 0 : 1;
      if (b.item?.change_percent == null) return -1;
      return Number(b.item.change_percent) - Number(a.item.change_percent);
    });
  return (
    <>
      <div
        id={controlsId}
        popover={controlsId ? 'auto' : undefined}
        className={controlsId ? 'watchlist-filter sidebar-watchlist-menu' : 'watchlist-filter'}
      >
        <input
          aria-label="Filter watchlist"
          placeholder="Filter symbols"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          aria-label="Sort watchlist"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          <option value="saved">Saved order</option>
          <option value="symbol">Symbol A–Z</option>
          <option value="change">Change %</option>
        </select>
      </div>
      <div className="watchlist-columns">
        <span>Symbol</span>
        <span>Last</span>
        <span>Chg</span>
        <span>Chg%</span>
      </div>
      {!rows.length && (
        <p className="card-note">
          {ordered.length ? 'No matching symbols.' : 'Use + to add a stored series.'}
        </p>
      )}
      {rows.map(({ symbol, item, chartSymbol }) => (
        <div className="saved-watch-row" key={item?.id ?? chartSymbol}>
          <button
            className="watchlist-quote"
            aria-pressed={item ? selectedId === item.id : chart?.selectedSymbol === chartSymbol}
            disabled={busy}
            onClick={() => (item ? onSelect(item) : chart?.onSelect(chartSymbol))}
            title={
              item
                ? `${item.name} · ${item.provider_id} · ${item.timeframe} · ${item.price_basis.replaceAll('_', ' ')} · ${item.last_time ?? 'No closed candle'} · Stored research data`
                : `${chartSymbol} · No saved research quote`
            }
          >
            <strong>{symbol}</strong>
            <span>{item?.last_close == null ? '—' : Number(item.last_close).toFixed(2)}</span>
            <span
              className={
                Number(item?.change) > 0 ? 'price-up' : Number(item?.change) < 0 ? 'price-down' : ''
              }
            >
              {item?.change == null
                ? '—'
                : `${Number(item?.change) > 0 ? '+' : ''}${Number(item?.change).toFixed(2)}`}
            </span>
            <span
              className={
                Number(item?.change_percent) > 0
                  ? 'price-up'
                  : Number(item?.change_percent) < 0
                    ? 'price-down'
                    : ''
              }
            >
              {item?.change_percent == null
                ? '—'
                : `${Number(item?.change_percent) > 0 ? '+' : ''}${Number(item?.change_percent).toFixed(2)}%`}
            </span>
          </button>
          {item && (
            <button
              className="watchlist-remove"
              aria-label={`Remove ${item.symbol} from watchlist`}
              disabled={busy}
              onClick={() => onRemove(item.id)}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </>
  );
}
