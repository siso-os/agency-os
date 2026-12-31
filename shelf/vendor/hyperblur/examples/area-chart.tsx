import { AreaChart } from "../hyperblur/area-chart"

const visits = [320, 410, 380, 520, 610, 580, 740, 820]
export default () => <AreaChart height={240} data={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon "].map((label, i) => ({ label, value: visits[i] }))} />
