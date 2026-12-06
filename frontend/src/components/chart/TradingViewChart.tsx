import type { ChartPreferences } from '../../stores/chartPreferences';
import { TradingViewEmbed } from './TradingViewEmbed';

export function TradingViewChart({
  symbol,
  interval,
  watchlist,
  preferences,
}: {
  symbol: string;
  interval: string;
  watchlist?: readonly string[];
  preferences?: ChartPreferences;
}) {
  return (
    <TradingViewEmbed
      key={watchlist?.join('|')}
      kind="advanced-chart"
      symbol={symbol}
      interval={interval}
      watchlist={watchlist}
      preferences={preferences}
    />
  );
}
