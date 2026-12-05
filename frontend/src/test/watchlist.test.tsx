import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WatchlistRows } from '../components/chart/WatchlistRows';
import type { WatchItem } from '../services/monitor';

it('filters and sorts stored changes, keeps missing changes last, and selects the exact source series', () => {
  const base = {
    instrument_id: '1',
    provider_id: 'import:test',
    timeframe: '1D',
    price_basis: 'raw',
    last_close: '11',
    last_time: '2026-12-03T00:00:00Z',
  };
  const items: WatchItem[] = [
    { ...base, id: 1, symbol: 'ZZZ', name: 'Zeta', change: null, change_percent: null },
    { ...base, id: 2, symbol: 'BBB', name: 'Beta', change: '1', change_percent: '10' },
    { ...base, id: 3, symbol: 'AAA', name: 'Alpha', change: '-1', change_percent: '-8' },
  ];
  const select = vi.fn();
  render(<WatchlistRows items={items} onSelect={select} onRemove={vi.fn()} busy={false} />);
  fireEvent.change(screen.getByLabelText('Sort watchlist'), { target: { value: 'change' } });
  expect(
    screen
      .getAllByRole('button')
      .filter((b) => !b.getAttribute('aria-label'))
      .map((b) => b.textContent?.slice(0, 3)),
  ).toEqual(['BBB', 'AAA', 'ZZZ']);
  fireEvent.change(screen.getByLabelText('Filter watchlist'), { target: { value: 'Beta' } });
  expect(screen.queryByText('ZZZ')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^BBB/ }));
  expect(select).toHaveBeenCalledWith(items[1]);
  expect(screen.getByText('+1.00')).toBeInTheDocument();
  expect(screen.getByText('+10.00%')).toBeInTheDocument();
});
