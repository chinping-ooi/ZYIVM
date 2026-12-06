import { createElement, useEffect, useRef, useState } from 'react';

export const MARKET_WIDGETS = {
  news: { tag: 'tv-news-feed', title: 'News Feed' },
  calendar: { tag: 'tv-economic-calendar', title: 'Economic Calendar' },
} as const;

export function TradingViewMarketWidget({ kind }: { kind: keyof typeof MARKET_WIDGETS }) {
  const { tag, title } = MARKET_WIDGETS[kind];
  const calendar = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>(() =>
    customElements.get(tag) ? 'ready' : 'loading',
  );

  useEffect(() => {
    if (status !== 'loading') return;

    const script = document.createElement('script');
    const calendarHost = calendar.current;
    if (calendarHost) {
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js';
      script.async = true;
      script.textContent = JSON.stringify({
        colorTheme: 'light',
        isTransparent: false,
        locale: 'en',
        importanceFilter: '-1,0,1',
        width: '100%',
        height: '100%',
      });
      const loaded = () => setStatus('ready');
      const failed = () => setStatus('unavailable');
      script.addEventListener('load', loaded);
      script.addEventListener('error', failed);
      calendarHost.append(script);
      const timeout = window.setTimeout(failed, 12000);

      return () => {
        window.clearTimeout(timeout);
        script.removeEventListener('load', loaded);
        script.removeEventListener('error', failed);
        script.remove();
      };
    }

    const finish = () => setStatus(customElements.get(tag) ? 'ready' : 'unavailable');
    script.type = 'module';
    script.src = `https://widgets.tradingview-widget.com/w/en/${tag}.js`;
    script.addEventListener('load', finish);
    script.addEventListener('error', finish);
    document.head.append(script);
    const timeout = window.setTimeout(finish, 12000);

    return () => {
      window.clearTimeout(timeout);
      script.removeEventListener('load', finish);
      script.removeEventListener('error', finish);
      script.remove();
    };
  }, [status, tag]);

  return (
    <>
      {status === 'loading' && <p role="status">Loading TradingView {title}…</p>}
      {status === 'unavailable' && <p role="alert">TradingView {title} is unavailable.</p>}
      {kind === 'calendar' && (
        <div className="tradingview-widget-container" ref={calendar} style={{ height: '100%' }}>
          <div
            className="tradingview-widget-container__widget"
            style={{ height: 'calc(100% - 24px)' }}
          />
          <a href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noreferrer">
            Economic Calendar by TradingView
          </a>
        </div>
      )}
      {kind === 'news' &&
        status === 'ready' &&
        createElement(tag, { style: { display: 'block', width: '100%', height: '100%' } })}
    </>
  );
}
