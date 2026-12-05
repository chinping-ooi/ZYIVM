import { useState } from 'react';
import type { WatchItem } from '../../services/monitor';

export function WatchlistRows({
  items,
  onSelect,
  onRemove,
  busy,
  controlsId,
  selectedId,
}: {
  items: WatchItem[];
  onSelect: (item: WatchItem) => void;
  onRemove: (id: number) => void;
  busy: boolean;
  controlsId?: string;
  selectedId?: number;
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('saved');
  const rows = items.filter((item) =>
    `${item.symbol} ${item.name}`.toLowerCase().includes(search.toLowerCase()),
  );
  if (sort === 'symbol') rows.sort((a, b) => a.symbol.localeCompare(b.symbol));
  if (sort === 'change')
    rows.sort((a, b) => {
      if (a.change_percent == null) return b.change_percent == null ? 0 : 1;
      if (b.change_percent == null) return -1;
      return Number(b.change_percent) - Number(a.change_percent);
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
          {items.length ? 'No matching symbols.' : 'Use + to add a stored series.'}
        </p>
      )}
      {rows.map((item) => (
        <div className="saved-watch-row" key={item.id}>
          <button
            className="watchlist-quote"
            aria-pressed={selectedId === item.id}
            disabled={busy}
            onClick={() => onSelect(item)}
            title={`${item.name} · ${item.provider_id} · ${item.timeframe} · ${item.price_basis.replaceAll('_', ' ')} · ${item.last_time ?? 'No closed candle'} · Stored research data`}
          >
            <strong>{item.symbol}</strong>
            <span>{item.last_close == null ? '—' : Number(item.last_close).toFixed(2)}</span>
            <span
              className={
                Number(item.change) > 0 ? 'price-up' : Number(item.change) < 0 ? 'price-down' : ''
              }
            >
              {item.change == null
                ? '—'
                : `${Number(item.change) > 0 ? '+' : ''}${Number(item.change).toFixed(2)}`}
            </span>
            <span
              className={
                Number(item.change_percent) > 0
                  ? 'price-up'
                  : Number(item.change_percent) < 0
                    ? 'price-down'
                    : ''
              }
            >
              {item.change_percent == null
                ? '—'
                : `${Number(item.change_percent) > 0 ? '+' : ''}${Number(item.change_percent).toFixed(2)}%`}
            </span>
          </button>
          <button
            className="watchlist-remove"
            aria-label={`Remove ${item.symbol} from watchlist`}
            disabled={busy}
            onClick={() => onRemove(item.id)}
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}
