import { useState } from "react"
import { RulerSlider } from "../arc/ruler-slider/ruler-slider"

export default () => { const [cm, set] = useState(172); return <div style={{ width: 420, maxWidth: "100%" }}><RulerSlider label="Height" unit="cm" min={120} max={220} value={cm} onValueChange={set} /></div> }
