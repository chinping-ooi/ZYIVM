import { Modal } from '../common/Modal';

const calculations = [
  {
    titleZh: 'EMA、ATR 与信号确认',
    descriptionZh:
      'EMA 以最初 N 根收盘价的平均值初始化。交叉规则比较相邻已收盘 K 线的快慢 EMA。快线从低于或等于慢线变为高于慢线时触发多头入场，反向交叉可触发退出。',
    extraZh:
      'ATR 对真实波幅使用 Wilder 平滑。真实波幅取最高价减最低价、最高价与前收盘价差的绝对值、最低价与前收盘价差的绝对值三者中的最大值。第一根使用最高价减最低价。收盘确认后，最早在下一根已有 K 线的开盘执行。',
    formulaZh: 'EMA[t] = EMA[t−1] + 2/(N+1) ×（本根收盘价 − EMA[t−1]）',
    title: 'EMA, ATR and signal confirmation',
    formula: 'EMA[t] = EMA[t−1] + 2/(N+1) × (Close[t] − EMA[t−1])',
    description:
      'EMA starts with the average of the first N closes. The crossover rule compares fast and slow EMAs on consecutive closed candles. A bullish cross enters when fast moves from at or below slow to above slow. A bearish cross can exit.',
    extra:
      'ATR uses Wilder smoothing of true range. True range is the largest of High − Low, |High − previous Close| and |Low − previous Close|. Its first value uses High − Low. A signal confirmed at a candle close can execute at the next observed open.',
  },
  {
    titleZh: '成交价、价差、滑点与手续费',
    descriptionZh:
      '价差是完整买卖报价差，每侧计入一半。滑点和手续费在买入与卖出时均计入。1 个基点（bp）等于 0.01%。',
    extraZh:
      '参考价为 100、价差为 2 bps、滑点为 2 bps 时，买入价为 100.03，卖出价为 99.97。手续费为 5 bps 时，以 100.03 买入 10 单位，额外手续费为 0.50015。',
    formulaZh:
      '成交偏移率 =（完整价差 bps ÷ 2 + 滑点 bps）÷ 10,000\n买入价 = 参考价 ×（1 + 偏移率）\n卖出价 = 参考价 ×（1 − 偏移率）\n手续费 = 成交价 × 数量 × 手续费 bps ÷ 10,000',
    title: 'Execution price, spread, slippage and commission',
    formula:
      'Friction = (spread bps ÷ 2 + slippage bps) ÷ 10,000\nBuy fill = reference price × (1 + friction)\nSell fill = reference price × (1 − friction)\nCommission = fill price × quantity × commission bps ÷ 10,000',
    description:
      'Spread is the full bid/ask difference. Half is applied on each side. Slippage and commission apply on entry and exit. One basis point (bp) is 0.01%.',
    extra:
      'For a reference price of 100, spread of 2 bps and slippage of 2 bps, the buy fill is 100.03 and the sell fill is 99.97. At 5 bps commission, buying 10 units at 100.03 costs a further 0.50015.',
  },
  {
    titleZh: '止损与止盈',
    descriptionZh:
      '结构止损使用信号 K 线当时已确认的支撑位。动态目标从已确认阻力位开始，之后可在收盘时更新为高于该收盘价的阻力位，下一根 K 线起生效。',
    extraZh:
      '入场价 100、固定止损 3%，止损位为 97。盈亏比为 2，目标位为 106。必要止损或目标缺失或无效时跳过入场。同根同时触及两者时止损优先。向下跳空越过止损以开盘价退出，向上跳空越过目标以目标价退出。',
    formulaZh:
      '固定止损 = 入场价 ×（1 − 止损百分比 ÷ 100）\nATR 止损 = 入场价 − 信号 ATR × 倍数\n固定目标 = 入场价 ×（1 + 目标百分比 ÷ 100）\n盈亏比目标 = 入场价 +（入场价 − 止损位）× 盈亏比',
    title: 'Stop loss and take profit',
    formula:
      'Fixed stop = entry fill × (1 − stop % ÷ 100)\nATR stop = entry fill − signal ATR × ATR multiple\nFixed target = entry fill × (1 + target % ÷ 100)\nReward/risk target = entry fill + (entry fill − stop) × reward/risk multiple',
    description:
      'A structure stop uses confirmed support available on the signal candle. A dynamic target starts at available confirmed resistance. It can update at later closes to resistance above that close, taking effect from the next bar.',
    extra:
      'An entry fill of 100 with a 3% fixed stop gives a stop of 97. A reward/risk multiple of 2 gives a target of 106. Entries are skipped if their required stop or target is missing or invalid. If both levels touch in one bar, the stop wins. A gap below the stop exits at the open. A gap above the target exits at the target.',
  },
  {
    titleZh: '仓位数量与可用现金',
    descriptionZh:
      '现金配置决定投入多少可用现金。风险仓位按初始止损处的预计损失计算，包含预计退出费用。允许小数数量。',
    extraZh:
      '资金 10,000、风险预算 1%，初始风险预算为 100。仓位受可用现金限制。跳空止损可能导致实际损失超过原风险预算。',
    formulaZh:
      '每单位入场成本 = 买入价 ×（1 + 手续费率）\n可买数量 = 可用现金 ÷ 每单位入场成本\n现金仓位 = 可买数量 × 配置百分比 ÷ 100\n每单位风险 = 每单位入场成本 − 止损时预计每单位净回款\n风险仓位 = min（可买数量，现金 × 风险百分比 ÷ 100 ÷ 每单位风险）',
    title: 'Position quantity and available cash',
    formula:
      'Entry unit cost = buy fill × (1 + commission rate)\nAffordable quantity = available cash ÷ entry unit cost\nCash sizing = affordable quantity × allocation % ÷ 100\nRisk per unit = entry unit cost − estimated net stop proceeds per unit\nRisk sizing = min(affordable quantity, cash × risk % ÷ 100 ÷ risk per unit)',
    description:
      'Cash allocation controls how much available cash funds a position. Risk sizing uses the expected loss at the initial stop, including estimated exit costs. Fractional quantities are allowed.',
    extra:
      'With capital of 10,000 and a 1% risk budget, the initial risk budget is 100. The simulator caps quantity at what cash can fund. A stop gap can produce a larger loss than the original risk budget.',
  },
  {
    titleZh: '交易盈亏、账户权益与总回报',
    descriptionZh:
      '持仓权益按当前收盘价估值，并扣除预计卖出价差、滑点和手续费。期末剩余持仓以最后收盘价结算。价差与滑点已反映在成交价及盈亏中。',
    extraZh:
      '净结果已包含成本，独立成本汇总用于解释成本影响。每个留出测试段从独立初始资金开始，盈亏分别计算。',
    formulaZh:
      '入场成本 = 入场价 × 数量 + 入场手续费\n退出回款 = 退出价 × 数量 − 退出手续费\n交易盈亏 = 退出回款 − 入场成本\n交易回报百分比 = 盈亏 ÷ 入场成本 × 100\n权益 = 现金 + 持仓预计净变现价值\n净利润 = 最终权益 − 初始资金\n总回报百分比 = 净利润 ÷ 初始资金 × 100',
    title: 'Trade profit, portfolio equity and total return',
    formula:
      'Entry cost = entry fill × quantity + entry commission\nExit proceeds = exit fill × quantity − exit commission\nTrade P/L = exit proceeds − entry cost\nTrade return % = trade P/L ÷ entry cost × 100\nEquity = cash + estimated net liquidation value of an open position\nNet profit = final equity − initial capital\nTotal return % = net profit ÷ initial capital × 100',
    description:
      'Equity marks an open position using the candle close, with estimated selling friction and commission. Remaining positions settle at the final close. Spread/slippage already affect fills and P/L.',
    extra:
      'Costs are included in net results. The separate cost totals explain their contribution. Each holdout segment starts with fresh capital, so its P/L is calculated independently.',
  },
  {
    titleZh: '回撤、胜率、盈利因子与期望值',
    descriptionZh:
      '净盈亏大于零为盈利交易。保本交易计入总交易数。最大连续亏损指连续负盈亏交易的最长次数。持有根数包含入场与退出 K 线。',
    extraZh:
      '两笔各盈利 100，一笔亏损 50，则盈利因子为 4、胜率为 66.67%、每笔期望值为 50。分母为零的比率显示 —。',
    formulaZh:
      '峰值 = 含初始资金的历史最高权益\n回撤百分比 =（峰值 − 当前权益）÷ 峰值 × 100\n最大回撤 = 观察到的最大回撤百分比\n胜率 = 盈利笔数 ÷ 已完成总笔数 × 100%\n盈利因子 = 盈利总额 ÷ 亏损总额绝对值\n期望值 = 平均每笔净盈亏\n实际盈亏比 = 平均盈利 ÷ 平均亏损绝对值',
    title: 'Drawdown, win rate, profit factor and expectancy',
    formula:
      'Peak = highest equity seen so far, including starting capital\nDrawdown % = (peak − current equity) ÷ peak × 100\nMaximum drawdown = largest observed drawdown %\nWin rate % = profitable trades ÷ all completed trades × 100\nProfit factor = sum of winning net P/L ÷ absolute sum of losing net P/L\nExpectancy = mean net P/L per trade\nRealized risk/reward = mean winning P/L ÷ mean absolute losing P/L',
    description:
      'A profitable trade has P/L greater than zero. Breakeven trades count in total trades. Maximum consecutive losses counts the longest uninterrupted run of negative P/L. Holding bars include the entry and exit bars.',
    extra:
      'For two winning trades of 100 each and one losing trade of 50, profit factor is 4, win rate is 66.67%, and expectancy is 50 per trade. A ratio with a zero denominator displays —.',
  },
  {
    titleZh: '夏普比率与索提诺比率',
    descriptionZh:
      '第一根的前期权益使用初始资金。假设无风险利率为零。非负收益在下行偏差中贡献零。分母不可用时显示 —。',
    extraZh:
      'A 对日线取 252、周线取 52、月线取 12。日内周期使用 A = 1，结果按每根已有 K 线计算。比较时应使用相同周期与计算约定。',
    formulaZh:
      '单根收益 = 当前权益 ÷ 前期权益 − 1\n夏普 = 平均单根收益 ÷ 总体标准差 × √A\n下行偏差 = √平均值（min(0, 单根收益)²）\n索提诺 = 平均单根收益 ÷ 下行偏差 × √A',
    title: 'Sharpe and Sortino',
    formula:
      'Bar return = current equity ÷ previous equity − 1\nSharpe = mean bar return ÷ population standard deviation × √A\nDownside deviation = √mean(min(0, bar return)²)\nSortino = mean bar return ÷ downside deviation × √A',
    description:
      'The initial capital is the previous equity for the first bar. The assumed risk-free rate is zero. Nonnegative returns contribute zero to downside deviation. An unavailable denominator displays —.',
    extra:
      'A is 252 for daily bars, 52 for weekly bars and 12 for monthly bars. Intraday results use A = 1 and are per observed bar. Compare ratios using the same interval and convention.',
  },
  {
    titleZh: '按时间划分的留出测试',
    descriptionZh:
      '选择 1,000 根 K 线，留出比例为 30%，前 700 根为样本内区间，后 300 根为留出区间。三个测试段会将最后 300 根分为各 100 根。',
    extraZh:
      '每段使用独立资金和固定策略参数。较早数据仅用于指标预热。每段从空仓开始，只执行该段内部生成的信号。区间必须有足够 K 线和预热历史。',
    formulaZh:
      '留出根数 = 向下取整（选定根数 × 留出百分比 ÷ 100）\n样本内根数 = 选定根数 − 留出根数\n将最后的留出区间按时间连续分段。',
    title: 'Chronological holdout and test segments',
    formula:
      'Holdout bars = floor(selected bars × holdout % ÷ 100)\nIn-sample bars = selected bars − holdout bars\nThe final holdout bars are split into consecutive test segments.',
    description:
      'For 1,000 selected bars and a 30% holdout, the first 700 bars form the in-sample segment and the last 300 form the holdout. Three test segments divide those final 300 bars into groups of 100.',
    extra:
      'Each segment starts with fresh capital and uses fixed strategy settings. Earlier data can warm indicators. A segment begins flat and first acts on signals generated inside that segment. Segments require sufficient bars and warm-up.',
  },
] as const;

const steps = [
  [
    'Market & dates',
    '市场与日期',
    'Choose the symbol, timeframe, provider and price basis. Dates use UTC candle opening dates. Trade times display Malaysia time (UTC+8).',
    '选择标的、周期、来源与复权口径。日期按 K 线开盘时间的 UTC 日期筛选，交易时间显示马来西亚时间（UTC+8）。',
  ],
  [
    'Strategy rules',
    '策略规则',
    'Choose entry and exit signals, stop, target and size. Save a named version to reuse these settings.',
    '选择入场、退出、止损、目标和仓位，保存命名版本以重复使用参数。',
  ],
  [
    'Capital & trading costs',
    '资金与交易成本',
    'Enter capital in the selected currency and check each cost in basis points.',
    '按标的币种填写资金，并确认每项成本的基点单位。',
  ],
  [
    'Time validation',
    '时间验证',
    'Reserve later history as a holdout. Set holdout to zero for a full-range run.',
    '将较晚历史留作测试；留出比例设为零时只进行完整区间回测。',
  ],
  [
    'Run backtest',
    '运行回测',
    'Review the charts and headline metrics, then expand performance, holdout and trade history.',
    '查看图表与关键数字，再展开详细绩效、留出测试与交易历史。',
  ],
  [
    'Compare and save',
    '对比与保存',
    'Archive the run, change a setting and compare results. Export JSON for a portable copy.',
    '归档结果，修改参数后进行对比。导出 JSON 留存可携带的副本。',
  ],
] as const;

const rules = [
  [
    'EMA crossover · EMA 交叉',
    'A bullish fast/slow cross enters. A bearish cross can exit. Fast and slow lengths apply to this rule.',
    '快线向上穿越慢线触发入场，向下穿越可触发退出。快慢周期设置用于此规则。',
  ],
  [
    'EMA alignment transition · EMA 排列变化',
    'Enter when EMA 5, 10, 20, 50, 100 and 200 first become bullishly ordered. A bearish transition can exit.',
    'EMA 5、10、20、50、100、200 首次形成多头排列时入场，转为空头排列可退出。',
  ],
  [
    'Confirmed EMA Flip · 已确认 EMA 翻转',
    'Enter when EMA 5 completes its bullish crossing sequence across all five targets. A bearish Flip can exit. Uses the shared 30-bar baseline and EMA 200 warm-up.',
    'EMA 5 完成穿越全部五条目标均线的多头序列后入场，确认空头 Flip 可退出。使用共享的 30 根 K 线基准，并需要 EMA 200 预热。',
  ],
  [
    'Risk controls only · 仅风险控制',
    'Exit by stop, target or end-of-range settlement.',
    '通过止损、止盈或区间结束结算退出。',
  ],
  [
    'Fixed / ATR / structure stop · 固定 / ATR / 结构止损',
    'Use a percentage distance, a volatility-based distance or confirmed support.',
    '按百分比距离、波动幅度或已确认支撑位设置止损。',
  ],
  [
    'Fixed / reward-risk / dynamic target · 固定 / 盈亏比 / 动态目标',
    'Use a percentage gain, initial risk multiple or confirmed resistance. Off retains the stop and exit signal.',
    '按百分比涨幅、初始止损距离倍数或已确认阻力位设置目标。关闭止盈后仍保留止损和退出信号。',
  ],
  [
    'Cash / risk sizing · 现金 / 风险仓位',
    'Allocate a fraction of available cash, or budget a fraction for the initial stop loss.',
    '选择投入部分可用现金，或将部分现金作为初始止损风险预算。',
  ],
] as const;

const topics = [
  {
    title: 'Read the results · 怎样解读结果',
    paragraphs: [
      [
        'The top chart shows prices and fills. Green arrows mark buys and red arrows mark exits. The middle pane shows equity after estimated costs. The lower pane shows drawdown.',
        '上方图表显示价格和成交，绿色箭头为买入，红色箭头为退出。中间显示扣除预计成本后的权益，下方显示回撤。',
      ],
      [
        'Read return alongside maximum drawdown, trade count and fees. Expand trade history to inspect signals and exit reasons. A low trade count provides limited evidence.',
        '将回报率与最大回撤、交易笔数和费用一起看。展开交易历史检查信号与退出原因。交易笔数少时，可用于判断的证据有限。',
      ],
      [
        'Compare runs using the same source, timeframe, dates, currency and price basis. Holdout shows later-period behavior with fixed settings. Each run retains its parameters and data fingerprint.',
        '比较时使用相同来源、周期、日期、币种和复权口径。留出测试展示固定参数在较晚区间的表现。每次运行保留参数与数据指纹。',
      ],
    ],
  },
  {
    title: 'Data and execution · 数据与成交',
    paragraphs: [
      [
        'The simulator uses stored closed candles, one cash-funded long position at a time, and next observed open fills. Stops and targets can execute on the entry candle. Final positions settle at the last close.',
        '模拟使用已存储的收盘 K 线，每次只持有一笔现金多头仓位，并按下一根已有 K 线的开盘成交。入场当根可触发止损或目标，期末剩余持仓以最后收盘价结算。',
      ],
      [
        'Earlier history warms indicators. Missing bars remain gaps. Missing required ATR, support or resistance skips entry. A last-candle signal cannot execute without a later open. No matching signals can produce zero trades.',
        '较早历史用于指标预热，缺失 K 线保留为空缺。必要 ATR、支撑或阻力缺失时跳过入场。最后一根产生的信号没有后续开盘可执行。没有匹配信号时可能为零笔交易。',
      ],
      [
        'The limit is 10,000 stored bars including warm-up. Too little history or a stored series above the limit produces an explicit error.',
        '输入上限为含预热的 10,000 根已存储 K 线。历史不足或已存序列超过上限时会显示明确错误。',
      ],
      [
        'Fractional quantities and OHLC fills are simulation assumptions. Dividends, tax, borrowing and market impact are excluded. Adjustment and company-event coverage depend on the dataset. Delisted assets may be missing.',
        '小数数量和 OHLC 成交是模拟假设。计算未纳入股息、税费、借贷和市场冲击。复权及公司事件覆盖取决于数据集，退市资产可能缺失。',
      ],
    ],
  },
  {
    title: 'Save, compare and export · 保存、对比与导出',
    paragraphs: [
      [
        'Save strategy version creates an immutable rule snapshot. Editing creates a draft which can become a new version. Archive run saves results and exact parameters in this browser’s IndexedDB.',
        '保存策略版本会建立固定规则快照。修改后成为草稿，可另存新版本。归档运行将结果和完整参数保存在当前浏览器的 IndexedDB。',
      ],
      [
        'View archived run opens saved output. Compare with archived run shows performance side by side. JSON includes bars, fills, curves, validation, parameters, engine version and SHA-256 fingerprint.',
        '查看归档可打开已存结果，对比归档可并排查看绩效。JSON 包含 K 线、成交、曲线、验证结果、参数、引擎版本和 SHA-256 指纹。',
      ],
      [
        'Records belong to this browser profile. Clearing site storage removes them. Export important runs for a separate copy. New runs use current backend data.',
        '记录属于当前浏览器配置。清除站点存储会删除记录，重要运行应导出副本。新运行使用后端当前数据。',
      ],
    ],
  },
  {
    title: 'Practical workflow · 为什么使用与怎样验证',
    paragraphs: [
      [
        'Use the same dataset and dates to see how one rule change affects entries, losses, costs and drawdown. Inspect individual trades, then test fixed settings in later periods.',
        '使用相同数据与日期，观察单项规则变更对入场、亏损、费用和回撤的影响。先检查逐笔交易，再在较晚区间测试固定参数。',
      ],
      [
        'Changing settings after viewing a holdout uses information from that period. Reserve another later period for a fresh test. Test segments use fixed preselected rules. Automated fitting is deferred.',
        '查看留出结果后再调参，已经使用了该区间的信息。应另留更晚区间作新测试。当前各测试段使用预先选定的固定规则，自动拟合仍待后续实现。',
      ],
    ],
  },
] as const;

function Bilingual({ en, zh }: { en: string; zh: string }) {
  return (
    <div className="guide-bilingual">
      <p lang="en">{en}</p>
      <p lang="zh-Hans">{zh}</p>
    </div>
  );
}

export function BacktestingGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Backtesting guide · 回测使用说明"
      className="backtesting-guide"
    >
      <Bilingual
        en="Use stored history to understand how your rules execute and how costs affect results."
        zh="使用已存历史数据，了解规则怎样执行，以及交易成本如何影响结果。"
      />
      <details open>
        <summary>Start here · 使用步骤</summary>
        <ol>
          {steps.map(([enTitle, zhTitle, en, zh]) => (
            <li key={enTitle}>
              <strong>
                {enTitle} · {zhTitle}
              </strong>
              <Bilingual en={en} zh={zh} />
            </li>
          ))}
        </ol>
      </details>
      <details>
        <summary>Choose rules · 规则用途</summary>
        <dl>
          {rules.map(([title, en, zh]) => (
            <div className="guide-rule" key={title}>
              <dt>{title}</dt>
              <dd>
                <Bilingual en={en} zh={zh} />
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <details>
        <summary>Calculations · 计算公式</summary>
        <Bilingual
          en="Expand each group to see its formulas, definitions and examples."
          zh="展开各组查看公式、定义与例子。"
        />
        {calculations.map(
          ({ title, titleZh, formula, formulaZh, description, descriptionZh, extra, extraZh }) => (
            <details key={title} className="backtest-calculation">
              <summary>
                {title} · {titleZh}
              </summary>
              <pre lang="en">{formula}</pre>
              <pre lang="zh-Hans">{formulaZh}</pre>
              <Bilingual en={description} zh={descriptionZh} />
              <Bilingual en={extra} zh={extraZh} />
            </details>
          ),
        )}
      </details>
      {topics.map(({ title, paragraphs }) => (
        <details key={title}>
          <summary>{title}</summary>
          {paragraphs.map(([en, zh]) => (
            <Bilingual key={en} en={en} zh={zh} />
          ))}
        </details>
      ))}
    </Modal>
  );
}
