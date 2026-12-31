import { useState } from "react"
import { Volume1, Volume2 } from "lucide-react"
import { ElasticSlider } from "../arc/elastic-slider/elastic-slider"

export default () => { const [v, set] = useState(64); return <div style={{ width: 400, maxWidth: "100%" }}><ElasticSlider label="Volume" value={v} onValueChange={set} marks={[0, { value: 50, label: "50%" }, 100]} format={(n: number) => `${n}%`} startIcon={<Volume1 size={16} />} endIcon={<Volume2 size={16} />} /></div> }
