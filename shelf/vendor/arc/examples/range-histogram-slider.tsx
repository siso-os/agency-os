import { useState } from "react"
import { RangeHistogramSlider } from "../arc/range-histogram-slider/range-histogram-slider"

const PRICES = Array.from({ length: 420 }, (_, i) => Math.round(Math.min(498, 60 + 190 * Math.abs(Math.sin(i * 1.7)) + 130 * Math.abs(Math.sin(i * 0.37)) + (i % 9) * 6)))

export default () => {
  const [range, set] = useState<[number, number]>([120, 340])
  return <div style={{ width: 420, maxWidth: "100%" }}><RangeHistogramSlider label="Price per night" data={PRICES} min={0} max={500} step={5} bins={32} value={range} onValueChange={set} format={(v: number) => `$${v}`} /></div>
}
