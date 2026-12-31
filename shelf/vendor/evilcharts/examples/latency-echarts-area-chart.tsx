import { EChartsLatencyAreaChart } from "../evilcharts/blocks/latency-echarts-area-chart"

// it fills whatever it is put in, so it needs a height
export default () => (
  <div className="h-80 w-full">
    <EChartsLatencyAreaChart />
  </div>
)
