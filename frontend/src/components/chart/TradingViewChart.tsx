import { TradingViewEmbed } from './TradingViewEmbed';

export function TradingViewChart({ symbol, interval }: { symbol: string; interval: string }) {
  return <TradingViewEmbed kind="advanced-chart" symbol={symbol} interval={interval} />;
}
