import { EChartsPayoutsLineChart } from "../evilcharts/blocks/payouts-echarts-line-chart"

// it fills whatever it is put in, so it needs a height
export default () => (
  <div className="h-80 w-full">
    <EChartsPayoutsLineChart />
  </div>
)
