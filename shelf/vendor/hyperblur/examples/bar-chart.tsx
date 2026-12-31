import { BarChart } from "../hyperblur/bar-chart"

const sold = [[42, 31], [55, 38], [48, 44], [71, 52], [66, 58], [83, 61]]
export default () => <BarChart height={240} seriesLabels={["This year", "Last year"]} data={["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((label, i) => ({ label, value: sold[i][0], value2: sold[i][1] }))} />
