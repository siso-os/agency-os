// origin: siso build (x50-bank). The analytics components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/analytics'
export const ANALYTICS_ENTRIES: BankEntry[] = [
  {
    id: 'kpi-spark', name: 'KpiSpark', job: 'analytics',
    summary: 'One KPI for a glance band: the value (short money, full on hover), the change against the previous period with a good or bad tone, and its period as a line (over the one before it, or in steps) or as bars that say their day under the pointer.',
    use_when: ['Report and dashboard glance bands (/m/report)', 'Any figure where the trend matters as much as the number'],
    avoid_when: ['A whole chart with axes (use the kit\'s AreaChart or TrendCard)', 'A number with no period behind it (use StatTile)'],
    origin: 'Hub: arc:sparkline (reviewed, rung 3: idea), component library stat-tiles.tsx and widgets/section-head.tsx HeadStats (value + change). The kit\'s KpiTile has no trend and its Sparkline is a whole chart; this is the composite, a small SVG on --sys roles.',
    files: [`${dir}/kpi-spark.tsx`, `${dir}/format.ts`, `${dir}/kpi.css`],
  },
  {
    id: 'kpi-row', name: 'KpiRow', job: 'analytics',
    summary: 'The figures at the head of a page in one open strip from edge to edge, no box round any: one to six KpiSparks, each a link to the page behind it, with its days as bars, its month over the one before, or its balance in steps. Three a row from the fifth on, two on a phone with an odd one leading.',
    use_when: ['The money or the counts at the head of a page (the workspace Home)', 'One to six figures that each have a page behind them'],
    avoid_when: ['One figure alone in a card (use KpiSpark)', 'A figure nobody can open or compare (use StatTile)'],
    origin: 'siso build for the first page of Agency OS, round the KpiSpark above.',
    files: [`${dir}/kpi-row.tsx`, `${dir}/kpi-spark.tsx`, `${dir}/kpi.css`],
  },
  {
    id: 'period-compare', name: 'PeriodCompare', job: 'analytics',
    summary: 'Two periods side by side: each figure this period and last, the change and its percent, coloured by which way is good for that figure.',
    use_when: ['Month against month, week against week, this year against last', 'Per-SKU comparisons (windowed, 10.000 rows)'],
    avoid_when: ['A trend over many periods (use a line chart)'],
    origin: 'component library PagePeriod.tsx has periods but no compare; a partner\'s report so_sanh pages; built on the kit\'s table look.',
    files: [`${dir}/period-compare.tsx`, `${dir}/format.ts`, `${dir}/analytics.css`],
  },
  {
    id: 'funnel-steps', name: 'FunnelSteps', job: 'analytics',
    summary: 'A funnel as a readable list: each step\'s count, a bar against the top, conversion from the step before and from the top, and the biggest drop marked.',
    use_when: ['Web and chat order funnels, lead to sale, quote to paid'],
    avoid_when: ['A funnel shape for a dashboard tile (use the kit\'s FunnelChart)'],
    origin: 'Hub: 21st:bklitai__funnel-chart--funnel-chart-five (rung 1 idea, not pasted), rebuilt as a list on --sys roles. The kit\'s FunnelChart draws the shape only.',
    files: [`${dir}/funnel-steps.tsx`, `${dir}/analytics.css`],
  },
  {
    id: 'pnl-statement', name: 'PnlStatement', job: 'analytics',
    summary: 'A profit and loss statement: income, costs, subtotals and the result with amount, share of revenue and a waterfall bar per row; costs masked for roles without the money right.',
    use_when: ['CEO month report, branch P&L, project P&L'],
    avoid_when: ['A dashboard tile (use the kit\'s Waterfall)', 'Any non-CEO screen without the server stripping costs first'],
    origin: 'Evil Charts (MIT) recharts-composed-chart.tsx idea of bars on a running total, rebuilt as table rows on --sys roles; the kit\'s Waterfall is the chart form. AGENTS.md rule 2 for the mask.',
    files: [`${dir}/pnl-statement.tsx`, `${dir}/analytics.css`],
  },
  {
    id: 'target-progress', name: 'TargetProgress', job: 'analytics',
    summary: 'A target for the period with a pace mark for where it should be by now, and the verdict in words: ahead, on pace, behind, reached or over.',
    use_when: ['Monthly sales targets, staff targets, purchase budgets'],
    avoid_when: ['Several targets against bands in one chart (use the kit\'s BulletChart)'],
    origin: 'component library progress.tsx (bar) and the kit\'s BulletChart (target mark), as one report row on --sys roles.',
    files: [`${dir}/target-progress.tsx`, `${dir}/format.ts`, `${dir}/analytics.css`],
  },
  {
    id: 'hour-heatmap', name: 'HourHeatmap', job: 'analytics',
    summary: 'When the shop sells: 7 weekdays × 24 hours shaded by value, one tab stop with arrow-key walking, every cell labelled, the peak marked and named.',
    use_when: ['Staffing and shift planning, ad scheduling, store hours'],
    avoid_when: ['A calendar of days (use the kit\'s CalendarHeat)', 'Arbitrary row × column matrices (use HeatmapMatrix)'],
    origin: 'Evil Charts (MIT) recharts-heatmap-chart.tsx levelOf pattern (level 0 empty, linear cuts between smallest and largest non-zero), rebuilt on --sys roles; the kit\'s HeatmapMatrix has no keyboard walk or peak.',
    files: [`${dir}/hour-heatmap.tsx`, `${dir}/analytics.css`],
  },
]
