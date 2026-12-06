import type { ChartPreferences } from '../../stores/chartPreferences';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';

import { tradingViewWidget, type WidgetKind } from './tradingView';

/** Recreate through documented embed options; no iframe internals or unsupported chart APIs. */
export function TradingViewEmbed({
  kind,
  symbol,
  interval,
  watchlist,
  preferences,
}: {
  kind: WidgetKind;
  symbol: string;
  interval: string;
  watchlist?: readonly string[];
  preferences?: ChartPreferences;
}) {
  const {
    title,
    script: source,
    options,
  } = tradingViewWidget(kind, symbol, interval, watchlist, preferences);
  const settings = JSON.stringify(options);
  const host = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'frame-ready' | 'failed'>('loading');
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let active = true;
    let frame: HTMLIFrameElement | null = null;
    const ready = () => {
      if (active) {
        window.clearTimeout(timeout);
        setStatus('frame-ready');
      }
    };
    const failed = () => {
      if (active) setStatus('failed');
    };
    const timeout = window.setTimeout(failed, 30000);
    const observer = new MutationObserver(() => {
      const inserted = container.querySelector('iframe');
      if (!inserted || inserted === frame) return;
      frame?.removeEventListener('load', ready);
      frame = inserted;
      frame.title = `TradingView ${title} · ${symbol}`;
      frame.addEventListener('load', ready);
    });
    observer.observe(container, { childList: true, subtree: true });
    const target = document.createElement('div');
    target.className = 'tradingview-widget-container__widget';
    const script = document.createElement('script');
    script.src = source;
    script.type = 'text/javascript';
    script.async = true;
    script.onerror = failed;
    script.textContent = settings;
    // React Strict Mode replays effects before this microtask. Only the live
    // effect may attach a script that resolves its container via currentScript.
    queueMicrotask(() => {
      if (active) container.append(target, script);
    });
    return () => {
      active = false;
      observer.disconnect();
      window.clearTimeout(timeout);
      frame?.removeEventListener('load', ready);
      script.onerror = null;
      container.replaceChildren();
    };
  }, [source, settings, title, symbol, attempt]);
  return (
    <section
      className={`tradingview-embed tradingview-embed--${kind} ${kind === 'advanced-chart' ? 'tradingview-chart' : ''}`}
      aria-label={kind === 'advanced-chart' ? 'TradingView market chart' : `TradingView ${title}`}
    >
      <div className="tradingview-widget-container" ref={host} />
      <div className="tradingview-credit">
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
          Track all markets on TradingView
        </a>
      </div>
      {status === 'loading' && (
        <div className="widget-loading" role="status">
          Loading TradingView {title}…
        </div>
      )}
      {status === 'failed' && (
        <div className="widget-load-error" role="alert">
          TradingView has not finished loading. Check your internet connection or content blockers.
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setStatus('loading');
              setAttempt((value) => value + 1);
            }}
          >
            {kind === 'advanced-chart' ? 'Retry chart' : 'Retry widget'}
          </Button>
        </div>
      )}
    </section>
  );
}
