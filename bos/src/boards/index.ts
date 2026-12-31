// Dashboards and reports: widgets a person arranges, charts that read, pages that print.
export { WidgetBoard, type WidgetBoardProps } from './widget-board.tsx'
export {
  BOARD_SIZE_ROWS,
  BOARD_SIZE_SPANS,
  defaultBoardLayout,
  localBoardStore,
  mergeBoardLayout,
  moveBoardItem,
  packBoardLayout,
  widgetShapeFor,
  type BoardLayout,
  type BoardLayoutStore,
  type BoardWidgetContext,
  type BoardWidgetDef,
  type BoardWidgetShape,
  type BoardWidgetSize,
  type PackedCell,
} from './board-layout.ts'
export { TrendChart, type TrendCallout, type TrendChartProps, type TrendPoint } from './trend-chart.tsx'
export { ShareChart, type ShareChartProps, type ShareSlice } from './share-chart.tsx'
export { RankingBars, type RankingBarsProps, type RankingRow } from './ranking-bars.tsx'
export { CalendarHeat, type CalendarHeatDay, type CalendarHeatProps } from './calendar-heat.tsx'
export { FunnelFlow, type FunnelFlowProps, type FunnelFlowStage } from './funnel-flow.tsx'
export { TargetDial, type TargetDialProps } from './target-dial.tsx'
export { NumberBand, NumberTile, type NumberTileProps } from './number-tile.tsx'
export { ReportPage, type ReportHighlight, type ReportPageProps, type ReportSection, type ReportTableRow } from './report-page.tsx'
export { PivotTable, type PivotRecord, type PivotTableProps } from './pivot-table.tsx'
export { arcPath, chartValue, linearScale, monotonePath, niceTicks, polar, sampleSeries, shortDateLabel, type Pt } from './scales.ts'
