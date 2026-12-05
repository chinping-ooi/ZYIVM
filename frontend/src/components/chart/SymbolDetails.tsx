import { DETAIL_WIDGETS, detailWidgetKinds } from './tradingView';
import { TradingViewEmbed } from './TradingViewEmbed';

/** Official information widgets share one scrollable panel, without nested tabs. */
export function SymbolDetails({ symbol, interval }: { symbol: string; interval: string }) {
  return (
    <section className="symbol-details-full" aria-label={`Information for ${symbol}`}>
      <p
        className="details-selection"
        title="App/watchlist selection. Symbol changes inside the native chart cannot update this panel. TradingView display data and ratings are independent of Zyrels research data; availability and delay vary by market."
      >
        <strong>{symbol}</strong>
      </p>
      {detailWidgetKinds(symbol).map((kind) => (
        <section
          key={kind}
          aria-label={DETAIL_WIDGETS[kind].title}
          className="symbol-detail-section"
        >
          <div className={`symbol-detail-stage symbol-detail-stage--${kind}`}>
            <TradingViewEmbed
              key={`${kind}|${symbol}|${interval}`}
              kind={kind}
              symbol={symbol}
              interval={interval}
            />
          </div>
        </section>
      ))}
    </section>
  );
}
