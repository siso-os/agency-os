import { EChartsAllocationSankeyChart } from "../evilcharts/blocks/allocation-echarts-sankey-chart"

// it fills whatever it is put in, so it needs a height
export default () => (
  <div className="h-96 w-full">
    <EChartsAllocationSankeyChart />
  </div>
)
