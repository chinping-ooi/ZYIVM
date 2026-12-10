import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  researchRequest,
  type Snapshot,
  type ResearchDetail,
  type FinancialReport,
  type ResearchEvent,
} from '../services/research';

const today = () => new Date().toISOString().slice(0, 10);
const display = (value: number | null | undefined) =>
  value == null ? 'N/A' : value.toLocaleString('en', { maximumFractionDigits: 4 });
const labels: Record<string, string> = {
  revenue: 'Revenue · 营收',
  net_income: 'Net income · 净利润',
  eps: 'EPS · 每股收益',
  assets: 'Assets · 资产',
  equity: 'Equity · 股东权益',
  debt: 'Debt · 有息债务',
  cash: 'Cash · 现金',
  operating_cash_flow: 'Operating cash flow · 经营现金流',
  capex: 'Capital expenditure · 资本开支',
  ebitda: 'EBITDA · 息税折旧摊销前利润',
  shares: 'Shares · 股数',
  price: 'Reference price · 参考价格',
  dividend_per_share: 'Dividend/share · 每股股息',
  revenue_growth_percent: 'Revenue growth (%) · 营收增长',
  profit_margin_percent: 'Profit margin (%) · 净利率',
  debt_to_equity: 'Debt/equity · 债务权益比',
  free_cash_flow: 'Free cash flow · 自由现金流',
  roe_percent: 'ROE (%) · 净资产收益率',
  roa_percent: 'ROA (%) · 资产收益率',
  market_cap: 'Market cap · 市值',
  enterprise_value: 'Enterprise value · 企业价值',
  dividend_yield_percent: 'Dividend yield (%) · 股息率',
  payout_ratio_percent: 'Payout (%) · 派息率',
  pe: 'P/E · 市盈率',
  pb: 'P/B · 市净率',
  ps: 'P/S · 市销率',
  ev_ebitda: 'EV/EBITDA',
  peg: 'PEG',
};
const importExample = {
  kind: 'financial',
  reports: [
    {
      subject: 'YOUR_SYMBOL',
      market: 'MY',
      period_start: '2025-01-01',
      period_end: '2025-12-31',
      published: '2026-03-01',
      basis: 'annual',
      currency: 'MYR',
      source_url: 'https://www.bursamalaysia.com/',
      revision: 'REPLACE_WITH_REPORT_ID',
      values: {
        revenue: null,
        net_income: null,
        assets: null,
        equity: null,
        debt: null,
        cash: null,
        operating_cash_flow: null,
        capex: null,
        eps: null,
      },
      events: [],
    },
  ],
};
const macroExample = {
  kind: 'macro',
  macro: {
    subject: 'YOUR_SERIES',
    name: 'Official series title',
    unit: 'Percent',
    frequency: 'Monthly',
    source_url: 'https://www.bnm.gov.my/',
    observations: [
      {
        date: '2026-01-01',
        published: '2026-02-01',
        value: null,
        revision: 'REPLACE_WITH_RELEASE_ID',
      },
    ],
    events: [],
  },
};

function EventTable({ events }: { events: ResearchEvent[] }) {
  if (!events.length) return <p>No eligible imported events · 暂无可用的已导入事件。</p>;
  return (
    <div className="backtest-table">
      <table>
        <thead>
          <tr>
            <th>Event · 事件</th>
            <th>Announced · 公布</th>
            <th>Effective · 生效</th>
            <th>Actual · 实际</th>
            <th>Expected · 预期</th>
            <th>Previous · 前值</th>
            <th>Source · 来源</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event, i) => (
            <tr key={i}>
              <td>
                {event.name} · {event.unit}
              </td>
              <td>{event.announced}</td>
              <td>{event.effective}</td>
              <td>{display(event.actual)}</td>
              <td>{display(event.expected)}</td>
              <td>{display(event.previous)}</td>
              <td>
                <a href={event.source_url} target="_blank" rel="noreferrer">
                  {event.revision}
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Statement({ report, initiallyOpen }: { report: FinancialReport; initiallyOpen: boolean }) {
  return (
    <details open={initiallyOpen}>
      <summary>
        {report.period_end} · {report.basis} · {report.currency}
      </summary>
      <p className="card-note">
        Period · 报告期 {report.period_start} – {report.period_end} · Published · 公布{' '}
        {report.published}
      </p>
      <p className="card-note">
        Revision · 修订 {report.revision} ·{' '}
        <a href={report.source_url} target="_blank" rel="noreferrer">
          Original filing · 原始报告
        </a>
      </p>
      <div className="research-metric-columns">
        <div className="backtest-table">
          <table>
            <thead>
              <tr>
                <th>Reported field · 财报数据</th>
                <th>Value · 数值</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(labels)
                .filter(([key]) => key in report.values)
                .map(([key, label]) => (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    <td>{display(report.values[key])}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="backtest-table">
          <table>
            <thead>
              <tr>
                <th>Calculation · 计算指标</th>
                <th>Value · 数值</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(report.metrics).map(([key, value]) => (
                <tr key={key}>
                  <th scope="row">{labels[key] ?? key}</th>
                  <td>{display(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <details>
        <summary>Corporate events · 公司事件</summary>
        <EventTable events={report.events} />
      </details>
    </details>
  );
}

export function ResearchPage() {
  const cache = useQueryClient();
  const [asOf, setAsOf] = useState(today);
  const [snapshotId, setSnapshotId] = useState('');
  const [cik, setCik] = useState('');
  const [macroId, setMacroId] = useState('CPIAUCSL');
  const [start, setStart] = useState('2020-01-01');
  const [input, setInput] = useState('');
  const [importKind, setImportKind] = useState<'financial' | 'macro'>('financial');
  const [notice, setNotice] = useState('');
  const catalog = useQuery({
    queryKey: ['research', 'catalog'],
    queryFn: () =>
      researchRequest<{
        macro: { id: string; name: string }[];
        availability: Record<string, string>;
      }>('/catalog'),
    retry: false,
  });
  const snapshots = useQuery({
    queryKey: ['research', 'snapshots'],
    queryFn: () => researchRequest<Snapshot[]>('/snapshots'),
    retry: false,
  });
  const detail = useQuery({
    queryKey: ['research', snapshotId, asOf],
    queryFn: () => researchRequest<ResearchDetail>(`/snapshots/${snapshotId}?as_of=${asOf}`),
    enabled: !!snapshotId && !!asOf,
    retry: false,
  });
  const sync = useMutation({
    mutationFn: ({ path, body }: { path: string; body: unknown }) =>
      researchRequest<Snapshot>(path, body),
    onSuccess: (row) => {
      setSnapshotId(String(row.id));
      setNotice('Snapshot saved · 数据快照已保存。');
      void cache.invalidateQueries({ queryKey: ['research', 'snapshots'] });
      void cache.invalidateQueries({ queryKey: ['research', String(row.id)] });
    },
  });
  function exportSnapshot() {
    if (!detail.data) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(detail.data, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `zyrels-research-${detail.data.id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const observations = detail.data?.analysis.observations;
  return (
    <div className="backtesting-page research-page">
      <header>
        <h1>Fundamentals &amp; Macro · 基本面与宏观</h1>
        <p className="card-note">
          Published source data, historical vintages and reproducible calculations ·
          有来源的财报、历史版本与可复现指标。
        </p>
      </header>
      <div className="research-controls">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setAsOf(String(new FormData(event.currentTarget).get('as_of')));
          }}
        >
          <label>
            As-of date · 截至日期
            <input type="date" name="as_of" defaultValue={asOf} max={today()} required />
          </label>
          <button type="submit" className="button button-outline button-sm">
            Apply date · 应用日期
          </button>
          <p className="card-note">Applied · 已应用 {asOf}</p>
        </form>
        <label>
          Saved snapshot · 已存快照
          <select value={snapshotId} onChange={(e) => setSnapshotId(e.target.value)}>
            <option value="">Choose a snapshot · 选择快照</option>
            {snapshots.data?.map((row) => (
              <option key={row.id} value={row.id}>
                {row.subject} · {row.provider} ·{' '}
                {new Date(row.retrieved_at).toLocaleString('en-GB', {
                  timeZone: 'Asia/Kuala_Lumpur',
                })}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details open>
        <summary>Get data · 获取数据</summary>
        <div className="research-metric-columns">
          <form
            className="research-provider-form"
            onSubmit={(e) => {
              e.preventDefault();
              sync.mutate({ path: '/sec', body: { cik, as_of: asOf } });
            }}
          >
            <h2>US filings · 美国财报</h2>
            <label>
              SEC CIK · 公司编号
              <input
                required
                pattern="[0-9]{1,10}"
                value={cik}
                onChange={(e) => setCik(e.target.value)}
                placeholder="e.g. 320193"
              />
            </label>
            <p className="card-note">
              Enter the company's verified SEC CIK. USD US-GAAP annual and quarter/YTD reports ·
              输入确认的 CIK，读取美元 US-GAAP 年报及季度/累计报告。
            </p>
            <button className="button button-outline button-sm" disabled={sync.isPending || !asOf}>
              Fetch SEC &amp; save · 获取并保存
            </button>
          </form>
          <form
            className="research-provider-form"
            onSubmit={(e) => {
              e.preventDefault();
              sync.mutate({
                path: '/fred',
                body: { series_id: macroId, start, end: asOf, as_of: asOf },
              });
            }}
          >
            <h2>FRED vintage · 宏观历史版本</h2>
            <label>
              Series · 序列
              <select value={macroId} onChange={(e) => setMacroId(e.target.value)}>
                {(catalog.data?.macro ?? []).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.id} · {row.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Start · 起始日期
              <input
                type="date"
                required
                value={start}
                max={asOf}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <p className="card-note">
              Fetch what was known on the selected as-of day · 读取截至所选日期当时已知的数据版本。
            </p>
            <button className="button button-outline button-sm" disabled={sync.isPending || !asOf}>
              Fetch FRED &amp; save · 获取并保存
            </button>
          </form>
        </div>
      </details>
      <details>
        <summary>Malaysia / BNM / official data import · 马股、BNM 与官方资料导入</summary>
        <p className="card-note">
          Provide public filing/release URLs, publication dates and revision IDs. Amounts use full
          currency units. Templates contain empty values ·
          填写公开报告链接、公布日期与修订号，金额使用完整币种单位。模板数值为空。
        </p>
        <label>
          Import type · 导入类型
          <select
            value={importKind}
            onChange={(e) => setImportKind(e.target.value as 'financial' | 'macro')}
          >
            <option value="financial">Financial reports · 财报</option>
            <option value="macro">Macro and calendar · 宏观与事件</option>
          </select>
        </label>
        <button
          type="button"
          className="button button-ghost button-sm"
          onClick={() =>
            setInput(
              JSON.stringify(importKind === 'financial' ? importExample : macroExample, null, 2),
            )
          }
        >
          Load empty template · 加载空模板
        </button>
        <label>
          Official-data JSON · 官方资料 JSON
          <textarea rows={13} value={input} onChange={(e) => setInput(e.target.value)} />
        </label>
        <button
          type="button"
          className="button button-outline button-sm"
          disabled={!input.trim() || sync.isPending}
          onClick={() => {
            try {
              const body = JSON.parse(input);
              sync.mutate({ path: '/imports', body });
              setNotice('');
            } catch {
              setNotice('Invalid JSON · JSON 格式无效。');
            }
          }}
        >
          Validate &amp; import · 校验并导入
        </button>
        <p className="card-note">
          Financial values include revenue, net_income, eps, assets, equity, debt, cash,
          operating_cash_flow, capex, shares, ebitda and dividend_per_share. Price requires
          price_date. Events include kind (dividend/split/earnings/central_bank), name, announced,
          effective, actual, expected, previous, unit, revision and source_url ·
          股价必须附日期，事件保留公布、生效、实际、预期及前值。
        </p>
      </details>
      {sync.isPending && (
        <p role="status">Retrieving and storing source data… · 正在获取并保存来源数据…</p>
      )}
      {notice && <p role="status">{notice}</p>}
      {[catalog.error, snapshots.error, detail.error, sync.error]
        .filter(Boolean)
        .map((error, i) => (
          <p key={i} role="alert">
            {error?.message}
          </p>
        ))}
      {snapshots.isPending && <p role="status">Reading archive… · 正在读取归档…</p>}
      {snapshots.data?.length === 0 && <p>No saved research data yet · 暂无已保存研究数据。</p>}
      {detail.isFetching && <p role="status">Reading as-of data… · 正在读取截至日期数据…</p>}
      {detail.data && (
        <section aria-label="Research results">
          <header className="backtest-result-heading">
            <h2>
              {detail.data.subject} · {detail.data.provider}
            </h2>
            <button
              type="button"
              className="button button-ghost button-sm"
              onClick={exportSnapshot}
            >
              Export JSON · 导出
            </button>
          </header>
          <p className="card-note">
            Retrieved · 获取时间{' '}
            {new Date(detail.data.retrieved_at).toLocaleString('en-GB', {
              timeZone: 'Asia/Kuala_Lumpur',
            })}{' '}
            MYT
          </p>
          {detail.data.analysis.reports && (
            <>
              <p className="card-note">
                Only filings published before the as-of day are eligible. N/A means missing inputs
                or incompatible periods · 仅显示截至日期前公布的财报。N/A 表示缺少输入或期间不可比。
              </p>
              {!detail.data.analysis.reports.length && (
                <p>No eligible reports · 该日期暂无可用报告。</p>
              )}
              {detail.data.analysis.reports.map((r, i) => (
                <Statement key={i} report={r} initiallyOpen={i === 0} />
              ))}
            </>
          )}
          {observations && (
            <>
              <h3>
                {detail.data.analysis.name} · {detail.data.analysis.unit} ·{' '}
                {detail.data.analysis.frequency}
              </h3>
              {detail.data.analysis.vintage && (
                <p className="card-note">
                  Vintage · 数据版本 {detail.data.analysis.vintage}. End-of-day snapshot, not an
                  original publication timestamp · 当日已知版本，原始发布时间不可用。
                </p>
              )}
              {detail.data.analysis.source_url && (
                <a href={detail.data.analysis.source_url} target="_blank" rel="noreferrer">
                  Source series · 来源序列
                </a>
              )}
              <div className="backtest-table research-observations">
                <table>
                  <thead>
                    <tr>
                      <th>Date · 观察日期</th>
                      <th>Value · 数值</th>
                      <th>Publication / vintage · 公布或版本</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...observations].reverse().map((r, i) => (
                      <tr key={i}>
                        <td>{r.date}</td>
                        <td>{display(r.value)}</td>
                        <td>
                          {r.published ?? detail.data?.analysis.vintage} · {r.revision ?? ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <details>
                <summary>Events · 事件日历</summary>
                <EventTable events={detail.data.analysis.events ?? []} />
              </details>
            </>
          )}
          <details>
            <summary>Provenance and calculation rules · 来源与计算规则</summary>
            <p className="card-note">SHA-256 · {detail.data.fingerprint}</p>
            <p>
              Net margin = net income / revenue. FCF = operating cash flow − capex. Debt/equity uses
              interest-bearing debt. ROE/ROA use annual income and average annual balance ·
              净利率为净利除营收，自由现金流为经营现金流减资本开支，债务比使用有息债务，ROE/ROA
              使用年度利润及平均余额。
            </p>
            <p>
              P/E, P/S, dividend yield and PEG require compatible annual inputs and dated prices.
              Missing values stay N/A. No quarter/YTD annualization ·
              估值需可比年度输入及带日期的股价，缺失显示 N/A，季度及累计数据不自动年化。
            </p>
            <p>
              Use the right sidebar for official company information and Economic Calendar widgets.
              Research snapshots have independent source and availability rules ·
              右栏可打开官方公司资讯与经济日历，研究快照独立保留来源与可用日期。
            </p>
          </details>
        </section>
      )}
    </div>
  );
}
